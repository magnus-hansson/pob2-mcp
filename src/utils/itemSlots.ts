import type { ItemSlot } from "../engine/schemas.js";

/**
 * The `get_items` slots PoB's UI shows (E8). `get_items` lists every slot control PoB creates,
 * including hidden ones: gear jewel sockets past the equipped item's socket count, unallocated tree
 * sockets, the inactive weapon set, and Ring 3 without the extra-ring flag. Consumers drop those.
 */
export function visibleItemSlots<T extends Pick<ItemSlot, "inactive" | "shown">>(items: readonly T[]): T[] {
  return items.filter((item) => !item.inactive && item.shown);
}

/**
 * A weapon slot of any weapon set: set 1's `Weapon 1`/`Weapon 2`, set 2's `Weapon 1 Swap`/`Weapon 2 Swap`, and from
 * PoB 0.25 set 3's `Weapon 1 Set 3`/`Weapon 2 Set 3` (Common.lua weaponSetSlotName). A weapon's jewel sockets
 * (`Weapon 1 Set 3 Jewel Socket 1`) are not weapon slots.
 */
export const WEAPON_SET_SLOT = /^Weapon [12](?: Swap| Set 3)?$/;

/** The visible slots plus the weapon slots of the inactive weapon sets (get_equipped_items `all_weapon_sets`). */
export function visibleOrWeaponSetSlots<T extends Pick<ItemSlot, "inactive" | "shown" | "slot">>(items: readonly T[]): T[] {
  return items.filter((item) => !item.inactive && (item.shown || WEAPON_SET_SLOT.test(item.slot)));
}
