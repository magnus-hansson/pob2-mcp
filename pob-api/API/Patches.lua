-- API/Patches.lua
-- The bridge's function patches (C-60, D-509, amendment 16 §5): each corrects a PoB bug that changes our numbers or
-- breaks the pipeline, without modifying PoB's own files in vendor/. Data fixes (parse-cache entries) live in
-- API/ParseFixes.lua; this module holds the patches that wrap a PoB method.
--
-- Every patch is a wrap set on PoB's class table, `common.classes.<Class>` (Modules/Common.lua:78-82), so it reaches
-- every instance and caller; its `revert` restores PoB's method. A class not yet loaded is loaded once with
-- LoadModule. A wrap refuses when the method it wraps is missing, so a renamed method fails loudly.
--
-- bootstrap.lua applies the list at step 5d, after the parse fixes (5c), before the server starts: each entry's
-- `apply` in its own pcall. A failure writes `[Patches] <pg> not applied: <error>` to stderr, the engine starts
-- without that patch, and the patch's retirement test then fails.
--
-- Each entry (Appendix A.3):
--   pg            its PoB gap (docs/build-guide/pob-gaps.md)
--   fingerprints  the PoB code it relies on, each { file, func, sha1 } (a function), { file, line, sha1 } (a data
--                 line) or { file, from, to, sha1 } (a block); checked by tests/static/patchFingerprints.test.ts and
--                 the upgrade script through scripts/patch-fingerprints.mjs, which says how each is cut and hashed
--   test          its retirement test, { file, case }: the case that turns the patch off and shows the pin's own code
--                 still has the bug; it holds only that assertion, and its title says to remove the entry when it fails
--   apply, revert set and remove the wrap
--   stub          (only while a unit hasn't built it) laid out, not applied
--
-- On a pin upgrade a patch retires only when its retirement test fails on that case; a changed fingerprint alone
-- means re-check the patch, never retire it (amendment 16 §4, step 7).
--
--   M.SWITCHED        the mark the compile sets on a PoB socket group it writes disabled but switched as needed
--   M.PATCHES         the list
--   M.wrap(c, m, f)   wraps PoB's method `m` of class `c` with f(pobMethod); returns the function that restores it
--   M.apply_all()     bootstrap's step 5d; returns { applied = {pg…}, failed = {{pg, error}…} }
--   M.apply(pg), M.revert(pg), M.applied()   one entry on or off, and which are on (for tests)
--   M.gem_group_count(groups)                PG-106's recount of a socket group list

local M = {}

-- D-510, D-518: the field the compile sets on a PoB socket group it writes disabled because the plan switches it as
-- needed (`switch`, amendment 16 §14). PoB counts only enabled groups against the skill slots, but a skill switched
-- off in the game still fills its slot, so PG-106's recount counts a marked group as if enabled. PoB doesn't save the
-- field, so a reload loses it and the compile sets it at every compile.
M.SWITCHED = 'pob2Switched'

-- PoB's class table `name`, loading its file once when it isn't loaded yet (as API/Lookup.lua loads Item).
local function class(name)
  local c = common.classes[name]
  if not c then
    LoadModule('Classes/' .. name)
    c = common.classes[name]
  end
  if type(c) ~= 'table' then error('PoB class ' .. name .. ' is not defined', 0) end
  return c
end

function M.wrap(className, method, make)
  local c = class(className)
  local pob = rawget(c, method)
  if type(pob) ~= 'function' then
    error('PoB method ' .. className .. '.' .. method .. ' is missing', 0)
  end
  local wrapped = make(pob)
  if type(wrapped) ~= 'function' then error('the wrap of ' .. className .. '.' .. method .. ' is not a function', 0) end
  c[method] = wrapped
  return function()
    if rawget(c, method) == wrapped then c[method] = pob end
  end
end

-- PG-106's rule (D-510, the game's): an enabled group counts against the skill slots when its first enabled active gem
-- (not a support) is granted by neither an item nor the tree; a group with no enabled active gem counts nothing. A
-- gem PoB can't resolve (no granted effect: a gem id the pin lacks, as in a file a newer PoB saved) is an ungranted
-- active gem, as PoB and the game count it. A group marked switched counts as if enabled. PoB counts a group once any
-- enabled gem in it isn't granted, supports included (Classes/SkillsTab.lua:1577-1582).
function M.gem_group_count(groups)
  local count = 0
  for _, group in ipairs(groups or {}) do
    if group.enabled or group[M.SWITCHED] then
      for _, gem in ipairs(group.gemList or {}) do
        local effect = gem.grantedEffect or (gem.gemData and gem.gemData.grantedEffect)
        if gem.enabled and not (effect and effect.support) then
          if not (gem.fromItem or gem.fromTree or (effect and (effect.fromItem or effect.fromTree))) then count = count + 1 end
          break
        end
      end
    end
  end
  return count
end

-- PG-106 (D-510, amendment 16 §6): a support in a granted skill made its group count against the skill slots. PoB
-- 0.25.0 lets supports decide nothing, so the wrap now matters for one case: a group the compile marks switched (D-518)
-- counts as if enabled, which PoB can't know. The wrap runs PoB's own count, so its lineage bookkeeping (GlobalGemAssignments[<gem>], :1583-1600) stays PoB's, then
-- overwrites the group total, which only PoB's skill-slot warning reads (Modules/CalcPerform.lua:3603-3609). Both
-- callers reach it: UpdateGemSlots (:1167) and BuildOps.get_main_output's refresh (D-428).
local restorePG106
local PG106 = {
  pg = 'PG-106',
  fingerprints = {
    { file = 'Classes/SkillsTab.lua',
      func = 'function SkillsTabClass:UpdateGlobalGemCountAssignments()',
      sha1 = '6d1b14b74dcb7b1b58263ed427cab642d2e33704' },
  },
  test = { file = 'tests/integration/pg106.test.ts',
    case = "with the patch reverted, PoB's own count leaves out a disabled group marked switched (if this fails, PoB counts switched groups itself: remove PG-106's entry from pob-api/API/Patches.lua)" },
  apply = function()
    restorePG106 = M.wrap('SkillsTab', 'UpdateGlobalGemCountAssignments', function(pob)
      return function(self, ...)
        pob(self, ...)
        GlobalGemAssignments.GemGroupCount = M.gem_group_count(self.socketGroupList)
      end
    end)
  end,
  revert = function()
    if restorePG106 then restorePG106() end
    restorePG106 = nil
  end,
}

-- PG-114 (D-512, amendment 16 §8): a granted skill gets quality 0. PoB makes a granted skill's group with quality 0
-- and never gives it one (Modules/CalcSetup.lua:2028-2038); a group a file saved keeps its saved value. The game's rule
-- (the user's, 2026-11-08): a granted skill gains base quality only on a wand, a staff or a sceptre, and it is the
-- item's own quality (raised with Arcanist's Etchers). A quarterstaff passes none: PoB's staff bases with subType
-- "Warstaff" (Data/Bases/staff.lua:162-164). A skill another item or a passive grants has no quality of its own; quality
-- modifiers (PoB's GemProperty) apply on top as PoB applies them.
--
-- M.gives_quality(item): whether `item`'s base passes its quality to the skills it grants (a wand, a staff that isn't a
-- quarterstaff, a sceptre). The compile's refusal of a quality on a granted skill's gem (API/Compile.lua) reads it too.
function M.gives_quality(item)
  local base = type(item) == 'table' and item.base or nil
  if type(base) ~= 'table' then return false end
  return base.type == 'Wand' or base.type == 'Sceptre' or (base.type == 'Staff' and base.subType ~= 'Warstaff')
end

-- The wrap: PoB's calculation setup calls ProcessSocketGroup on every granted group right after it makes or updates it,
-- `sourceItem` and the gem's `fromItem` set (CalcSetup.lua:2026-2057), so the wrap reaches every calculation, the first
-- included, by every path. For a group whose source item gives quality, it sets each item-granted gem's quality to the
-- item's, then runs PoB's method: an import's 0 never hides the item's, and a value saved on the group doesn't stand.
-- Every other group (no source item, another base, a passive's skill) keeps PoB's value.
local restorePG114
local PG114 = {
  pg = 'PG-114',
  fingerprints = {
    { file = 'Classes/SkillsTab.lua',
      func = 'function SkillsTabClass:ProcessSocketGroup(socketGroup)',
      sha1 = '65913fa62ee4e95d26246d366b72cf576415f18e' },
    { file = 'Modules/CalcSetup.lua',
      from = '-- Process extra skills granted by items or tree nodes',
      to = 'build.skillsTab:ProcessSocketGroup(group)',
      sha1 = '19debb73543f42c3238c45088c9f8b520bbb2585' },
  },
  test = { file = 'tests/integration/pg114.test.ts',
    case = "with the wrap reverted, PoB's own quality of the quality 20 Shrine Sceptre's Purity of Ice is 0 (if this fails, PoB gives a granted skill its item's quality: remove PG-114's entry from pob-api/API/Patches.lua)" },
  apply = function()
    restorePG114 = M.wrap('SkillsTab', 'ProcessSocketGroup', function(pob)
      return function(self, socketGroup, ...)
        local item = type(socketGroup) == 'table' and socketGroup.sourceItem or nil
        if item and M.gives_quality(item) then
          local quality = tonumber(item.quality) or 0
          for _, gem in ipairs(socketGroup.gemList or {}) do
            if gem.fromItem then gem.quality = quality end
          end
        end
        return pob(self, socketGroup, ...)
      end
    end)
  end,
  revert = function()
    if restorePG114 then restorePG114() end
    restorePG114 = nil
  end,
}

-- PG-117: PoB 0.25's build-planner export section selects the first entry of its tree, skill and item set lists
-- (ImportTabClass:RefreshBuildPlannerSets, SetSel(1)) even when a list is empty, and its select function indexes the
-- nil entry. A build whose load raised (an invalid class id) keeps an empty spec list, and the next frame, the next
-- load's, raises there, so every later load fails until the engine restarts. The wrap leaves the lists as they are
-- when one is empty; PoB fills them again at the next refresh.
local restorePG117
local PG117 = {
  pg = 'PG-117',
  fingerprints = {
    { file = 'Classes/ImportTab.lua',
      func = 'function ImportTabClass:RefreshBuildPlannerSets()',
      sha1 = '6175260840cecbb13a8b5052222c6f9ba9b9ca89' },
  },
  test = { file = 'tests/integration/pg117.test.ts',
    case = "with the wrap reverted, a valid load after a load that raised fails in ImportTab (if this fails, PoB guards its build-planner lists: remove PG-117's entry from pob-api/API/Patches.lua)" },
  apply = function()
    restorePG117 = M.wrap('ImportTab', 'RefreshBuildPlannerSets', function(pob)
      return function(self, ...)
        local b = self.build
        if b and b.treeTab and b.skillsTab and b.itemsTab and (#(b.treeTab.specList or {}) == 0
            or #(b.skillsTab.skillSetOrderList or {}) == 0 or #(b.itemsTab.itemSetOrderList or {}) == 0) then
          return
        end
        return pob(self, ...)
      end
    end)
  end,
  revert = function()
    if restorePG117 then restorePG117() end
    restorePG117 = nil
  end,
}

M.PATCHES = { PG106, PG114, PG117 }

local applied = {}

local function entry(pg)
  for _, e in ipairs(M.PATCHES) do
    if e.pg == pg then return e end
  end
  error('no patch ' .. tostring(pg), 0)
end

function M.apply(pg)
  local e = entry(pg)
  if applied[e.pg] then return false end
  e.apply()
  applied[e.pg] = true
  return true
end

function M.revert(pg)
  local e = entry(pg)
  if not applied[e.pg] then return false end
  e.revert()
  applied[e.pg] = nil
  return true
end

function M.applied()
  local out = {}
  for _, e in ipairs(M.PATCHES) do
    if applied[e.pg] then out[#out + 1] = e.pg end
  end
  return out
end

function M.apply_all()
  local out = { applied = {}, failed = {} }
  for _, e in ipairs(M.PATCHES) do
    if not e.stub then
      local ok, err = pcall(M.apply, e.pg)
      if ok then
        out.applied[#out.applied + 1] = e.pg
      else
        out.failed[#out.failed + 1] = { pg = e.pg, error = tostring(err) }
        io.stderr:write('[Patches] ' .. tostring(e.pg) .. ' not applied: ' .. tostring(err) .. '\n')
      end
    end
  end
  return out
end

return M
