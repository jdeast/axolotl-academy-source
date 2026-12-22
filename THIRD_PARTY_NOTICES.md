# Third-party art

## Fluent Emoji (src/assets/emoji.ttf, content/paint-by-number/reef-turtle.json and the emoji pictures)

The emoji font is built by `tools/make-emoji-font.py`, the "Reef Turtle" paint-by-numbers picture by
`tools/make-reef-scene.py` (turtle and tropical fish), and the paint-by-numbers pictures listed in
`tools/make-pbn-emoji.ts` (strawberry, frog, cat, unicorn, dinosaur and so on) by that tool, from the 3D images in Microsoft's Fluent Emoji,
https://github.com/microsoft/fluentui-emoji, used under the MIT License:

> MIT License
>
> Copyright (c) Microsoft Corporation.
>
> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
> documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
> rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
> persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
> Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
> WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
> COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
> OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Letter sounds (content/phonics/audio/)

Cut from Wikipedia's IPA sound recordings on Wikimedia Commons by `tools/make-letter-sounds.py` (trimmed, faded,
normalized, held sounds slowed down; x = k + s, qu = k + w, ai = e + ee). The clips are adaptations and are shared under
the same license as their source: **CC BY-SA 3.0** (https://creativecommons.org/licenses/by-sa/3.0/), except j, whose
source is in the public domain. Several sources are also offered under the GFDL; we use them under CC BY-SA 3.0.

| Sound | Source file | Author | License |
|---|---|---|---|
| a | [Near-open front unrounded vowel.ogg](https://commons.wikimedia.org/wiki/File:Near-open_front_unrounded_vowel.ogg) | Denelson83 | CC BY-SA 3.0 |
| i | [Near-close near-front unrounded vowel.ogg](https://commons.wikimedia.org/wiki/File:Near-close_near-front_unrounded_vowel.ogg) | Denelson83 | CC BY-SA 3.0 |
| o | [Open back rounded vowel.ogg](https://commons.wikimedia.org/wiki/File:Open_back_rounded_vowel.ogg) | Denelson83 | CC BY-SA 3.0 |
| e | [Open-mid front unrounded vowel.ogg](https://commons.wikimedia.org/wiki/File:Open-mid_front_unrounded_vowel.ogg) | Denelson83 | CC BY-SA 3.0 |
| u | [Open-mid back unrounded vowel.ogg](https://commons.wikimedia.org/wiki/File:Open-mid_back_unrounded_vowel.ogg) | Denelson83 | CC BY-SA 3.0 |
| ee | [Close front unrounded vowel.ogg](https://commons.wikimedia.org/wiki/File:Close_front_unrounded_vowel.ogg) | Denelson83 | CC BY-SA 3.0 |
| oo | [Close back rounded vowel.ogg](https://commons.wikimedia.org/wiki/File:Close_back_rounded_vowel.ogg) | Denelson83 | CC BY-SA 3.0 |
| ai (first half) | [Close-mid front unrounded vowel.ogg](https://commons.wikimedia.org/wiki/File:Close-mid_front_unrounded_vowel.ogg) | Denelson83 | CC BY-SA 3.0 |
| s | [Voiceless alveolar sibilant.ogg](https://commons.wikimedia.org/wiki/File:Voiceless_alveolar_sibilant.ogg) | Peter Isotalo | CC BY-SA 3.0 |
| sh | [Voiceless palato-alveolar sibilant.ogg](https://commons.wikimedia.org/wiki/File:Voiceless_palato-alveolar_sibilant.ogg) | Peter Isotalo | CC BY-SA 3.0 |
| z | [Voiced alveolar sibilant.ogg](https://commons.wikimedia.org/wiki/File:Voiced_alveolar_sibilant.ogg) | uploaded by Karmosin | CC BY-SA 3.0 |
| m | [Bilabial nasal.ogg](https://commons.wikimedia.org/wiki/File:Bilabial_nasal.ogg) | uploaded by Karmosin | CC BY-SA 3.0 |
| n | [Alveolar nasal.ogg](https://commons.wikimedia.org/wiki/File:Alveolar_nasal.ogg) | uploaded by Pmx | CC BY-SA 3.0 |
| ng | [Velar nasal.ogg](https://commons.wikimedia.org/wiki/File:Velar_nasal.ogg) | uploaded by Karmosin | CC BY-SA 3.0 |
| l | [Alveolar lateral approximant.ogg](https://commons.wikimedia.org/wiki/File:Alveolar_lateral_approximant.ogg) | uploaded by Karmosin | CC BY-SA 3.0 |
| r | [Alveolar approximant.ogg](https://commons.wikimedia.org/wiki/File:Alveolar_approximant.ogg) | Erutuon | CC BY-SA 3.0 |
| th | [Voiceless dental fricative.ogg](https://commons.wikimedia.org/wiki/File:Voiceless_dental_fricative.ogg) | uploaded by Karmosin | CC BY-SA 3.0 |
| f | [Voiceless labiodental fricative.ogg](https://commons.wikimedia.org/wiki/File:Voiceless_labiodental_fricative.ogg) | uploaded by Karmosin | CC BY-SA 3.0 |
| v | [Voiced labiodental fricative.ogg](https://commons.wikimedia.org/wiki/File:Voiced_labiodental_fricative.ogg) | uploaded by Karmosin | CC BY-SA 3.0 |
| h | [Voiceless glottal fricative.ogg](https://commons.wikimedia.org/wiki/File:Voiceless_glottal_fricative.ogg) | uploaded by Karmosin | CC BY-SA 3.0 |
| p | [Voiceless bilabial plosive.ogg](https://commons.wikimedia.org/wiki/File:Voiceless_bilabial_plosive.ogg) | uploaded by Karmosin | CC BY-SA 3.0 |
| t | [Voiceless alveolar plosive.ogg](https://commons.wikimedia.org/wiki/File:Voiceless_alveolar_plosive.ogg) | uploaded by Karmosin | CC BY-SA 3.0 |
| k | [Voiceless velar plosive.ogg](https://commons.wikimedia.org/wiki/File:Voiceless_velar_plosive.ogg) | uploaded by Karmosin | CC BY-SA 3.0 |
| b | [Voiced bilabial plosive.ogg](https://commons.wikimedia.org/wiki/File:Voiced_bilabial_plosive.ogg) | uploaded by Karmosin | CC BY-SA 3.0 |
| d | [Voiced alveolar plosive.ogg](https://commons.wikimedia.org/wiki/File:Voiced_alveolar_plosive.ogg) | uploaded by Karmosin | CC BY-SA 3.0 |
| g | [Voiced velar plosive 02.ogg](https://commons.wikimedia.org/wiki/File:Voiced_velar_plosive_02.ogg) | uploaded by BetacommandBot | CC BY-SA 3.0 |
| w | [Voiced labio-velar approximant.ogg](https://commons.wikimedia.org/wiki/File:Voiced_labio-velar_approximant.ogg) | uploaded by Karmosin | CC BY-SA 3.0 |
| y | [Palatal approximant.ogg](https://commons.wikimedia.org/wiki/File:Palatal_approximant.ogg) | uploaded by Karmosin | CC BY-SA 3.0 |
| j | [Voiced palato-alveolar affricate.ogg](https://commons.wikimedia.org/wiki/File:Voiced_palato-alveolar_affricate.ogg) | Octane (English Wikipedia) | Public domain |
| ch | [Voiceless palato-alveolar affricate.ogg](https://commons.wikimedia.org/wiki/File:Voiceless_palato-alveolar_affricate.ogg) | Peter Isotalo | CC BY-SA 3.0 |

## Natural Earth via world-atlas (content/map-explorer/world.json)

Map Explorer's country shapes are Natural Earth 1:50m Admin 0 countries (public domain, https://www.naturalearthdata.com),
as packaged in world-atlas 2.0.2 (https://github.com/topojson/world-atlas), projected and simplified by
`tools/make-world-map.ts`. world-atlas is used under the ISC License:

> Copyright 2013-2019 Michael Bostock
>
> Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby
> granted, provided that the above copyright notice and this permission notice appear in all copies.
>
> THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL
> IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
> INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN
> AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR
> PERFORMANCE OF THIS SOFTWARE.


## Quick, Draw! dataset (content/doodle-guess/robot-doodles.json, content/doodle-guess/robot-model.json)

The Doodle Guess robot's drawings are a selection of player doodles from the Quick, Draw! dataset by Google,
https://github.com/googlecreativelab/quickdraw-dataset, and its recognizer is a small network trained on that dataset by
`tools/make-robot-doodles.py`. The doodles are selected and the network is derived from the data; the dataset is made
available under the Creative Commons Attribution 4.0 International license,
https://creativecommons.org/licenses/by/4.0/.

## Glacier National Park photo (content/puzzle-pool/glacier-grinnell-lake.jpg)

"Beargrass above Grinnell Lake", National Park Service (GlacierNPS), 2019. Public domain,
https://commons.wikimedia.org/wiki/File:Beargrass_above_Grinnell_Lake_(48490252327).jpg. Resized to 2400 × 1600.
