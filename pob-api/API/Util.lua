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

-- How many weapon sets the pin knows: 3 from PoB 0.25 (Common.lua weaponSetSlotName), else 2.
function M.weapon_set_limit()
  return type(_G.weaponSetSlotName) == 'function' and 3 or 2
end

return M
