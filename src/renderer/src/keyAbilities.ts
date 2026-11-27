import type { AbilityKey } from '../../shared/types'

/**
 * Basic abilities the Tracker shows by default: escapes, spell shields and the main catch tool.
 * Abilities with a long cooldown are added on top (see App.tsx). Clicking Q/W/E in the Sheet changes the choice.
 */
export const DEFAULT_KEY_ABILITIES: Record<string, AbilityKey[]> = {
  Ahri: ['E'], Akali: ['W'], Blitzcrank: ['Q'], Caitlyn: ['E'], Camille: ['E'], Ekko: ['E'], Ezreal: ['E'],
  Fiora: ['W'], Fizz: ['E'], Gragas: ['E'], Graves: ['E'], Hecarim: ['E'], Irelia: ['W'], Jax: ['E'],
  Kaisa: ['E'], Kassadin: ['E'], Katarina: ['E'], Kayn: ['E'], Kindred: ['W'], Leblanc: ['W'], LeeSin: ['W'],
  Leona: ['E'], Lucian: ['E'], Lux: ['Q'], Morgana: ['Q', 'E'], Nautilus: ['Q'], Nocturne: ['W'], Pyke: ['Q'],
  Renekton: ['E'], Riven: ['E'], Samira: ['W'], Sivir: ['E'], Sylas: ['E'], Talon: ['E'], Thresh: ['Q'],
  Tristana: ['W'], Vayne: ['Q'], Xayah: ['E'], Yasuo: ['W'], Yone: ['E'], Zed: ['W'], Zoe: ['E'],
}
