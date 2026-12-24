# SRP Radial Menu

Middle click a token or the map in Foundry v14 for a radial menu. Fabula Ultima (projectfu), D&D 5e (dnd5e 6.x) and Pathfinder 2e (pf2e 8.x).

![The radial menu opening around a token, then its second ring](https://srpmango.com/static/w/readme-radial.webp)

<table>
  <tr>
    <td valign="top" width="50%"><img src="https://srpmango.com/static/w/readme-radial-2.webp" alt="A second ring"><br><b>A second ring</b><br>Pick Act and it opens into Guard, Hinder, Study, Objective and more.</td>
    <td valign="top" width="50%"><img src="https://srpmango.com/static/w/readme-radial-4.webp" alt="Your character's color"><br><b>Your character's color</b><br>The ring takes the color of the character you are playing.</td>
  </tr>
</table>

- Click to keep it open, or hold, move to a slot and let go. Wheel: next page, or moves a long list. 1-8: pick. Esc or right click: close.
- On your own token your character acts. On somebody else your character acts on them, and they become the target when the action is used.
- A GM acts with the clicked token, or with the one selected token on the clicked one.
- Two steps: the inner ring holds groups, the outer ring what is in them. Weapons, spells, skills and items open as a list. Effects has one more step: groups (stats up, stats down, protection, boons, trouble), then the effect.
- Status and Effects go on the clicked token (or the whole selection when it is part of one), only for characters you own. The menu stays open so you can pick several.
- Pages: ACTION, MACRO (hotbar 1-8 until changed; drag a macro or item in, right click to empty) and TABLE.
- Colour: SRP HUD Theme colour of the acting character, else its player's colour, else red for foes (the Default set). Each theme also has fixed colour sets, one colour of your own, and every part by hand (Advanced).
- Themes: Field (the first one) and Paper Wheel (printed card wheel: board slots, a ring of labels with ▲, a window for the chosen one, a rivet). Each opens and closes its own way.
- Studio (Configure Settings → SRP Radial Menu → Open studio): theme, colours, picture on the disc, size, motion and the button that opens the menu (middle, right, Shift + left, mouse back or forward, or a key; click to keep open or hold, move and let go), tried on a test map in the window. A GM can save it for everyone and let players choose their own.

- D&D 5e: Attack (equipped weapons; every weapon for NPCs), Spell (castable ones, faint when no slot is left), Feature (features with a use), Item (consumables), Act (ability check, save, skills in four groups, initiative, death save, short and long rest). Token adds Temp HP. Exhaustion: click adds a level, right click takes one off.
- Pathfinder 2e: Strike (each strike opens attack 1/2/3 with the MAP written in the ring, damage, critical), Spell (prepared slots, spontaneous, innate, focus, cantrips; faint when spent), Action (actions and feats with a cost), Item (consumables), Act by skill like PF2e Convenient Actions (Basic, Athletics, Acrobatics, Intimidation, Deception, Diplomacy, Stealth, Thievery, Medicine, Perception with Initiative, Knowledge, Other skills, Saving throw with Recovery), each with its check and its actions, every action with its own icon. Conditions with a value (Frightened, Clumsy…): click +1, right click -1.

## Install

In Foundry's **Add-on Modules** tab press **Install Module** and paste this into **Manifest URL**:

```
https://github.com/srpthemangoeater/srp-radial-menu/releases/latest/download/module.json
```

## Compatibility

| | Supported | Tested on |
| --- | --- | --- |
| **Foundry VTT** | 14 | 14.368, 14.369 |
| **Fabula Ultima** (`projectfu`) | 5.0 | 5.0.0-rc.2 |
| **D&D 5e** (`dnd5e`) | 6.0 and newer | 6.0.5, 6.0.6 |
| **Pathfinder 2e** (`pf2e`) | 8.0 and newer | 8.5.1 |

The menu needs one of these three systems. Foundry 13 and older are not supported. Foundry 15 has not been tried.

## License

The code is under the [MIT License](LICENSE); the fonts in `fonts/` are under the SIL Open Font License, each with its own file. Made with the help of AI (Claude).

An independent project, not affiliated with or endorsed by Need Games, Rooster Games, Wizards of the Coast or Paizo. It holds no rules text: names and numbers come from the game system you have installed.

The pictures in this README are not covered by the MIT License. Figures in the pictures: stage costume designs by Wilhelm (William Charles Pitcher, 1858-1925), © Victoria and Albert Museum, London. Maps: [2-Minute Tabletop](https://2minutetabletop.com/) (CC BY-NC 4.0).

## Tests

`npm test`
