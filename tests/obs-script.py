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
pressed, logs = 0, {}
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
print('ok')
