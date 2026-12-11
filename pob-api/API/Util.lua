-- API/Util.lua (PoE2)
-- Version-portable helpers over PoB internals.
--
-- construct(className, ...): build a PoB class instance across PoB's two constructor styles.
--   * Old style (pinned v0.23.1): `new(className, ...)` forwards constructor args to the class
--     constructor, e.g. `new('Item', raw)`.
--   * New style (PoB dev head): `new(className)` takes no constructor args, and the constructor
--     is a method named after the class: `new('Item'):Item(raw)`.
-- The style is detected from `new` itself (spike S-2): the old `new` is vararg, the new one isn't.

local M = {}

local NEW_STYLE = nil

local function is_new_style()
  if NEW_STYLE == nil then
    if type(new) ~= 'function' then
      error('construct: PoB global new() is not available (HeadlessWrapper not booted)')
    end
    NEW_STYLE = not debug.getinfo(new, 'u').isvararg
  end
  return NEW_STYLE
end

function M.construct(className, ...)
  if is_new_style() then
    local object = new(className)
    object[className](object, ...)
    return object
  end
  return new(className, ...)
end

-- PoB's calcs tab's output rebuild, with the build's output revision moved on first, as PoB's frame loop does before it
-- rebuilds (Modules/Build.lua OnFrame). PoB 0.25 keys caches to the revision: the skills tab's weapon-set validity
-- (Classes/SkillsTab.lua CacheSocketGroupWeaponSetValidity) is cleared only when it changes, so without it a group would
-- be judged by the weapons of the build, loadout or stage calculated first.
function M.build_output()
  build.outputRevision = (build.outputRevision or 0) + 1
  return build.calcsTab:BuildOutput()
end

-- Each socket group's weapon sets (PoB 0.25's set1/set2/set3), to put back with restore_group_sets after a measure with
-- another weapon set active: PoB takes a set away from a group whose skill can't be used with that set's weapons
-- (SkillsTab:ReconcileSocketGroupWeaponSets) and never gives it back, so without this a measure would change the build
-- and judge every later one by its own weapons.
function M.group_sets()
  local out = {}
  for _, group in ipairs(build and build.skillsTab and build.skillsTab.socketGroupList or {}) do
    out[#out + 1] = { group = group, group.set1, group.set2, group.set3 }
  end
  return out
end
function M.restore_group_sets(saved)
  for _, s in ipairs(saved or {}) do
    s.group.set1, s.group.set2, s.group.set3 = s[1], s[2], s[3]
  end
end

-- The item set's active weapon set. PoB 0.25 keeps it as `weaponSet` (1-3, ItemsTab.lua loadWeaponSet); earlier
-- releases as the flag `useSecondWeaponSet` (set 2 when true).
function M.weapon_set(itemSet)
  if not itemSet then return 1 end
  if itemSet.weaponSet ~= nil then return tonumber(itemSet.weaponSet) or 1 end
  return itemSet.useSecondWeaponSet and 2 or 1
end

-- Make weapon set `set` (1-3) active on the item set, in whichever field the pin reads. A nil `set` is set 1.
function M.set_weapon_set(itemSet, set)
  set = tonumber(set) or 1
  if itemSet.weaponSet ~= nil then
    itemSet.weaponSet = set
  else
    itemSet.useSecondWeaponSet = set == 2
  end
end

-- Whether the pin keeps a config set's custom modifiers as blocks (PoB 0.24+: configSet.customModsList, each
-- {title, enabled, text}, ConfigTab:BuildModList) rather than as the text option `customMods` (0.23).
function M.custom_mods_blocks(cs)
  return type(cs) == 'table' and type(cs.customModsList) == 'table'
end

-- Write `text` as the config set's custom modifiers in one enabled block (0.24+). It replaces every block, as the
-- old text option's write did; with `append`, the set's blocks that hold text are kept and the new one follows them.
-- Returns true, or nil when the pin has no blocks.
function M.set_custom_mods(cs, text, append)
  if not M.custom_mods_blocks(cs) then return nil end
  local blocks = {}
  if append then
    for _, b in ipairs(cs.customModsList) do
      if type(b) == 'table' and tostring(b.text or ''):match('%S') then blocks[#blocks + 1] = b end
    end
  end
  blocks[#blocks + 1] = { title = #blocks == 0 and 'Default' or 'Plan', enabled = true, text = tostring(text or '') }
  cs.customModsList = blocks
  if type(cs.input) == 'table' then cs.input.customMods = nil end
  return true
end

-- How many weapon sets the pin knows: 3 from PoB 0.25 (Common.lua weaponSetSlotName), else 2.
function M.weapon_set_limit()
  return type(_G.weaponSetSlotName) == 'function' and 3 or 2
end

return M
