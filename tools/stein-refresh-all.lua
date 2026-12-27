--[[
SteinFloor: point every Stein source at this folder, refresh them all at once, and add the GSPro scene.

Install once: OBS > Tools > Scripts > + > pick this file (tools\stein-refresh-all.lua).
Then either:
  - click a button in the Scripts window, or
  - set a hotkey: OBS > Settings > Hotkeys > "Stein: refresh all sources".

Use this folder: changes each Stein source in the open scene collection to the same page in the
folder this script is in. Use it after the floor's folder was moved or renamed. Only the folder part
of the address changes: options such as ?target=left stay, and so do sizes and positions.

Refresh all: presses each browser source's own "Refresh cache of current page" button.

Add the GSPro scene: makes a new scene, "Stein - GSPro", with every piece of the GSPro floor as a source of
its own, to move and size as you like. It never changes a scene you already have: if the name is taken, the
new one gets a number.

The first two only touch sources that are in a folder named SteinFloor or stein-sim-floor. Others are left alone.
]]

local obs = obslua
local hotkey_id = obs.OBS_INVALID_HOTKEY_ID

-- Where the floor's own folder ends in a path or address (the position of the "/" after its name),
-- or nil when it isn't a Stein one. Anything after a "?" is options, not folders.
local function folder_end(path)
  local plain = path:gsub("\\", "/"):gsub("%?.*$", ""):lower()
  local found, from = nil, 1
  while true do
    local _, slash = plain:find("/stein%-sim%-floor[^/]*/", from)
    local _, slash2 = plain:find("/steinfloor/", from)
    if slash2 and (not slash or slash2 < slash) then slash = slash2 end
    if not slash then return found end
    found, from = slash, slash
  end
end

-- The same page in another folder. base has no slash at its end.
local function rebase(path, base)
  local at = folder_end(path)
  if not at then return path end
  local rest = path:sub(at)
  local scheme = path:match("^%a+://[^/]*/")
  if scheme then return scheme .. base:gsub("%%", "%%%%"):gsub(" ", "%%20") .. rest end
  return base .. rest:gsub("\\", "/")
end

STEIN_TEST = { rebase = rebase, folder_end = folder_end }   -- for tests/obs-script.py

local function text(source, key)
  local s = obs.obs_source_get_settings(source)
  local v = obs.obs_data_get_string(s, key) or ""
  obs.obs_data_release(s)
  return v
end

local function each_source(fn)
  local sources = obs.obs_enum_sources()
  if sources == nil then return end
  for _, source in ipairs(sources) do fn(source, obs.obs_source_get_unversioned_id(source)) end
  obs.source_list_release(sources)
end

local function is_stein(source)
  return folder_end(text(source, "url")) ~= nil or folder_end(text(source, "local_file")) ~= nil
end

local function use_this_folder()
  local base = script_path():gsub("\\", "/"):gsub("/+$", ""):gsub("/tools$", "")
  local seen, changed = 0, 0
  each_source(function(source, id)
    local keys = id == "browser_source" and { "url", "local_file" } or id == "image_source" and { "file" } or {}
    local new, stein, differs = obs.obs_data_create(), false, false
    for _, key in ipairs(keys) do
      local old = text(source, key)
      if folder_end(old) then
        stein = true
        local now = rebase(old, base)
        if now ~= old then
          differs = true
          obs.obs_data_set_string(new, key, now)
        end
      end
    end
    if stein then seen = seen + 1 end
    if differs then
      changed = changed + 1
      obs.obs_source_update(source, new)
    end
    obs.obs_data_release(new)
  end)
  obs.script_log(obs.LOG_INFO, "[stein-floor] " .. changed .. " of " .. seen .. " Stein sources changed to " .. base)
end

local function refresh_all()
  local count = 0
  each_source(function(source, id)
    if id ~= "browser_source" or not is_stein(source) then return end
    local props = obs.obs_source_properties(source)
    local button = obs.obs_properties_get(props, "refreshnocache")
    if button ~= nil then
      obs.obs_property_button_clicked(button, source)
      count = count + 1
    end
    obs.obs_properties_destroy(props)
  end)
  obs.script_log(obs.LOG_INFO, "[stein-floor] refreshed " .. count .. " Stein sources")
end

-- GSPro pieces (written by make-obs-scenes.py): name, piece, x, y, width, height on the canvas, size of the page, rotation
local GSPRO = {
  { "GSPro - Light", "light", 705, 280, 340, 340, 680, 680, 0 },
  { "GSPro - Club", "club", 655, 145, 440, 120, 880, 240, 0 },
  { "GSPro - Lie", "lie", 1105, 160, 320, 90, 640, 180, 0 },
  { "GSPro - To Pin", "pin", 310, 350, 350, 190, 700, 380, 0 },
  { "GSPro - Hole", "hole", 30, 1080, 1080, 260, 1080, 260, 270 },
  { "GSPro - Last Shot", "last", 1105, 345, 320, 220, 640, 440, 0 },
  { "GSPro - Dial Ball Speed", "ball", 1435, 300, 200, 200, 400, 400, 0 },
  { "GSPro - Dial Smash", "smash", 1435, 500, 200, 200, 400, 400, 0 },
  { "GSPro - Dial Club Speed", "clubspeed", 1435, 700, 200, 200, 400, 400, 0 },
}
-- end of GSPro pieces

local function name_taken(name)
  local source = obs.obs_get_source_by_name(name)
  if source == nil then return false end
  obs.obs_source_release(source)
  return true
end

local function vec(x, y)
  local v = obs.vec2()
  v.x, v.y = x, y
  return v
end

local function add_gspro_scene()
  local base = script_path():gsub("\\", "/"):gsub("/+$", ""):gsub("/tools$", "")
  local page = "http://absolute/" .. base:gsub("%%", "%%25"):gsub(" ", "%%20") .. "/gspro.html?piece="
  local name, n = "Stein - GSPro", 1
  while name_taken(name) do n = n + 1; name = "Stein - GSPro " .. n end
  local scene = obs.obs_scene_create(name)
  for _, p in ipairs(GSPRO) do
    local source = obs.obs_get_source_by_name(p[1])        -- made before: the same source, in the new scene too
    if source == nil then
      local s = obs.obs_data_create()
      obs.obs_data_set_bool(s, "is_local_file", false)
      obs.obs_data_set_string(s, "url", page .. p[2])
      obs.obs_data_set_int(s, "width", p[7])
      obs.obs_data_set_int(s, "height", p[8])
      obs.obs_data_set_string(s, "css", "")
      source = obs.obs_source_create("browser_source", p[1], s, nil)
      obs.obs_data_release(s)
    end
    local item = obs.obs_scene_add(scene, source)
    obs.obs_sceneitem_set_alignment(item, 5)               -- placed by its top left corner
    obs.obs_sceneitem_set_pos(item, vec(p[3], p[4]))
    obs.obs_sceneitem_set_rot(item, p[9])
    obs.obs_sceneitem_set_bounds_type(item, obs.OBS_BOUNDS_SCALE_INNER)
    obs.obs_sceneitem_set_bounds(item, vec(p[5], p[6]))
    obs.obs_source_release(source)
  end
  obs.obs_scene_release(scene)
  obs.script_log(obs.LOG_INFO, "[stein-floor] added the scene " .. name .. " with " .. #GSPRO .. " sources")
end

function script_description()
  return "<b>SteinFloor</b><br><b>Use this folder</b> points every Stein source in this scene collection at the folder this script is in. " ..
         "Use it after the floor's folder was moved.<br><b>Refresh</b> clears every Stein source's cache. Use it after updating the files.<br><b>Add the GSPro scene</b> makes a new scene with every piece of the GSPro floor, each to move on its own. A hotkey is under Settings > Hotkeys: \"Stein: refresh all sources\"."
end

function script_properties()
  local props = obs.obs_properties_create()
  obs.obs_properties_add_button(props, "stein_folder", "Use this folder for all Stein sources", function() use_this_folder(); return false end)
  obs.obs_properties_add_button(props, "stein_refresh", "Refresh all Stein sources", function() refresh_all(); return false end)
  obs.obs_properties_add_button(props, "stein_gspro", "Add the GSPro scene", function() add_gspro_scene(); return false end)
  return props
end

function script_load(settings)
  hotkey_id = obs.obs_hotkey_register_frontend("stein_refresh_all", "Stein: refresh all sources",
    function(pressed) if pressed then refresh_all() end end)
  local saved = obs.obs_data_get_array(settings, "stein_refresh_all")
  obs.obs_hotkey_load(hotkey_id, saved)
  obs.obs_data_array_release(saved)
end

function script_save(settings)
  local saved = obs.obs_hotkey_save(hotkey_id)
  obs.obs_data_set_array(settings, "stein_refresh_all", saved)
  obs.obs_data_array_release(saved)
end
