# Design of the phone app

White or black, as the phone is set. The television's picture brings the colour; everything around it stays plain. All of it is in `src/phone/phone.css`.

## Colour
| Name | Light | Dark | For |
| - | - | - | - |
| `--bg` | `#fff` | `#000` | the page |
| `--sheet` | `#fff` | `#151518` | a sheet that comes up |
| `--fill` | `#f1f1f4` | `#1f1f24` | buttons, fields, notes from others |
| `--press` | `#e3e3e8` | `#303037` | a button under the finger |
| `--ink` | `#0b0b0f` | `#fff` | text |
| `--soft` | `#65656f` | `#a3a3ad` | second line of text |
| `--me` | `#1f4bff` | `#3d62ff` | what is on, and what this phone wrote |
| `--solid` | `#0b0b0f` | `#fff` | the main button, and what is chosen |
| `--off` | `#c4c4cc` | `#4a4a52` | a switch that is off |
| `--wrong` | `#c21f1f` | `#ff8f85` | an error |

One solid button in an area. Blue is never decoration. The apps' own pictures keep their colours.

## Type
Google Sans (variable, with Hebrew). Page title 34 bold, sheet title 26 bold, text 17, second line 14 to 15, tab names 12. Weight and size make the order; there are no small labels above headings.

## Shape and space
- No shadows (but for a row being dragged), no borders, no cards around groups.
- Round: buttons, keys, notes 22, television 24, sheet 32.
- 16 at the sides of the page, text 20. At least 44 for anything pressed.

## Parts
- **Notes** are a talk: this phone's in blue on the left, others' in grey on the right, the one on the television at the bottom, next to the line where the next is written.
- **Remote:** a ring of arrows around a solid OK, volume as a blue column to drag, four round keys with names, the player at the bottom.
- **Lists** are plain rows with a switch. An underlined second line opens settings.
- **Sheet:** title on the right, one button on the left: solid if it saves, grey if it only closes.

## Motion
Pages slide a little to their side, sheets come from the bottom, a pressed button shrinks. Only `transform` and `opacity`; none with reduced motion.

## Words
Hebrew, short, plain. A button says what it does. No dot separators.
