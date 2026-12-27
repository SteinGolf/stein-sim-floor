"""Check tools/stein-refresh-all.lua against a pretend OBS: pip install lupa, then python3 tests/obs-script.py"""
import pathlib
from lupa import LuaRuntime

HERE = pathlib.Path(__file__).resolve().parent.parent
FAKE = '''
sources = {
  { id = "browser_source", s = { url = "http://absolute/D:/stein-sim-floor-main/fx.html?logo=1" } },
  { id = "browser_source", s = { local_file = "D:\\\\stein-sim-floor-main\\\\tiles\\\\shape.html" } },
  { id = "image_source",   s = { file = "D:/stein-sim-floor-main/assets/stein-logo-cream.png" } },
  { id = "browser_source", s = { url = "https://example.com/?x=/stein-sim-floor/" } },
  { id = "browser_source", s = { url = "http://absolute/D:/Stein%20Golf%20Suite/SteinFloor/tiles/wind.html?target=up" } },
  { id = "wasapi_output_capture", s = {} },
}
pressed, logs, made, refs = 0, {}, {}, 0
function script_path() return "D:/Stein Golf Suite/SteinFloor/tools/" end
obslua = {
  OBS_INVALID_HOTKEY_ID = -1, LOG_INFO = 1,
  obs_enum_sources = function() return sources end, source_list_release = function() end,
  obs_source_get_unversioned_id = function(x) return x.id end,
  obs_source_get_settings = function(x) return x.s end, obs_data_release = function() end,
  obs_data_get_string = function(s, k) return s[k] or "" end,
  obs_data_create = function() return {} end, obs_data_set_string = function(s, k, v) s[k] = v end,
  obs_source_update = function(x, new) for k, v in pairs(new) do x.s[k] = v end end,
  obs_source_properties = function(x) return x end, obs_properties_get = function() return 1 end,
  obs_property_button_clicked = function() pressed = pressed + 1 end, obs_properties_destroy = function() end,
  obs_properties_create = function() return {} end,
  obs_properties_add_button = function(p, id, label, fn) p[id] = fn end,
  script_log = function(_, t) logs[#logs + 1] = t end,
  -- scenes: made keeps every source by name, refs counts the ones not let go of
  OBS_BOUNDS_SCALE_INNER = 2, vec2 = function() return {} end,
  obs_data_set_int = function(s, k, v) s[k] = v end, obs_data_set_bool = function(s, k, v) s[k] = v end,
  obs_get_source_by_name = function(n) if made[n] then refs = refs + 1 end return made[n] end,
  obs_source_release = function(x) refs = refs - 1 end, obs_scene_release = function(x) refs = refs - 1 end,
  obs_scene_create = function(n) refs = refs + 1; made[n] = { name = n, items = {} }; return made[n] end,
  obs_source_create = function(id, n, s) refs = refs + 1; made[n] = { id = id, name = n, s = s }; return made[n] end,
  obs_scene_add = function(sc, x) local i = { source = x }; sc.items[#sc.items + 1] = i; return i end,
  obs_sceneitem_set_alignment = function(i, v) i.align = v end, obs_sceneitem_set_pos = function(i, v) i.pos = v end,
  obs_sceneitem_set_rot = function(i, v) i.rot = v end, obs_sceneitem_set_bounds_type = function(i, v) i.bt = v end,
  obs_sceneitem_set_bounds = function(i, v) i.bounds = v end,
}
'''
lua = LuaRuntime()
lua.execute(FAKE)
lua.execute((HERE / 'tools' / 'stein-refresh-all.lua').read_text())
g = lua.globals()
props = g.script_properties()
want = ['http://absolute/D:/Stein%20Golf%20Suite/SteinFloor/fx.html?logo=1',
        'D:/Stein Golf Suite/SteinFloor/tiles/shape.html',
        'D:/Stein Golf Suite/SteinFloor/assets/stein-logo-cream.png',
        'https://example.com/?x=/stein-sim-floor/',
        'http://absolute/D:/Stein%20Golf%20Suite/SteinFloor/tiles/wind.html?target=up']
for round_ in (1, 2):   # pressing it twice changes nothing more
    props['stein_folder']()
    got = [g.sources[i + 1].s['url'] or g.sources[i + 1].s['local_file'] or g.sources[i + 1].s['file'] for i in range(5)]
    assert got == want, got
props['stein_refresh']()
assert g.pressed == 3, g.pressed
assert '3 of 4' in g.logs[1] and '0 of 4' in g.logs[2], list(g.logs.values())

# the GSPro scene: the same sources in the same places as the ready-made scenes, and never over an old one
import json
ready = json.loads((HERE / 'obs' / 'Stein-Floor-Scenes.json').read_text())
by = {x['name']: x for x in ready['sources']}
props['stein_gspro'](); props['stein_gspro']()
assert g.refs == 0, g.refs
assert g.made['Stein - GSPro 2'] and not g.made['Stein - GSPro 3']
for scene in ('Stein - GSPro', 'Stein - GSPro 2'):
    items = list(g.made[scene]['items'].values())
    wanted = by['Stein - GSPro']['settings']['items']
    assert len(items) == len(wanted) == 9
    for i, w in zip(items, wanted):
        s = by[w['name']]['settings']
        assert (i.source.name, i.source.s.url, i.source.s.width, i.source.s.height) == (w['name'], s['url'], s['width'], s['height'])
        assert (i.pos.x, i.pos.y, i.bounds.x, i.bounds.y, i.rot, i.align, i.bt) == (w['pos']['x'], w['pos']['y'], w['bounds']['x'], w['bounds']['y'], w['rot'], 5, 2), w['name']
print('ok')
