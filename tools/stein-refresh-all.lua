--[[
SteinFloor: point every Stein source at this folder, and refresh them all at once.

Install once: OBS > Tools > Scripts > + > pick this file (tools\stein-refresh-all.lua).
Then either:
  - click a button in the Scripts window, or
  - set a hotkey: OBS > Settings > Hotkeys > "Stein: refresh all sources".

Use this folder: changes each Stein source in the open scene collection to the same page in the
folder this script is in. Use it after the floor's folder was moved or renamed. Only the folder part
of the address changes: options such as ?target=left stay, and so do sizes and positions.

Refresh all: presses each browser source's own "Refresh cache of current page" button.

Both only touch sources that are in a folder named SteinFloor or stein-sim-floor. Others are left alone.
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

function script_description()
  return "<b>SteinFloor</b><br><b>Use this folder</b> points every Stein source in this scene collection at the folder this script is in. " ..
         "Use it after the floor's folder was moved.<br><b>Refresh</b> clears every Stein source's cache. Use it after updating the files. A hotkey is under Settings > Hotkeys: \"Stein: refresh all sources\"."
end

function script_properties()
  local props = obs.obs_properties_create()
  obs.obs_properties_add_button(props, "stein_folder", "Use this folder for all Stein sources", function() use_this_folder(); return false end)
  obs.obs_properties_add_button(props, "stein_refresh", "Refresh all Stein sources", function() refresh_all(); return false end)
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
