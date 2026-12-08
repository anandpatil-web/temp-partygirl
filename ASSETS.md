# MADE TO BE NOTICED — assets

Real material only: the campaign film (ProRes master), its soundtrack, QWEEN's
end-card wordmark, QWEEN's brand fonts (Richmond Display + Avenir Next LT Pro,
loaded from the same Adobe Fonts kit qween.com uses), and real QWEEN products.

## The pieces she wears (from qween.com, 2 Dec 2026)

| Piece | Variant | Price | On stage (held film close-ups) |
|---|---|---|---|
| Confetti Cascade Necklace | G8N26CFA0RART4000 | ₹2,07,037 | 02 (in the bar clip), 03, 08 |
| Cluster Confetti Oval Bangle | G8B26DBA7RAR0113D | ₹2,02,966 | 04, 08 |
| Glitterball Burst Earrings | G8E26DBA3RAR01000 | ₹1,45,390 | 05, 08 |
| Fireworks Fan Necklace | G8N26DBA4RAR0113D | ₹2,28,587 | 07, 08 |

**No 3D renders are used in the film** (removed on request, 2 Dec 2026). The GLBs
for the bangle and earrings are still in `media/catalogue/` and the 3D engine
(`js/engine/ProductStage.js`) is intact but never loaded; a `product` layer in
`config/party-girl.scenes.js` would bring it back.

Also in the shop's Party Girl edit (catalogue `prsn = party-girl`): Worth the Wait,
Power Play Emerald Drops, My Blue Era Ring (GLBs kept, no longer on stage).

## Still missing

| Need | Why |
|---|---|
| Catalogue product + GLB for the bracelet at 29.8–30.6 s (scene 06) | scene 06 uses the film's own macro as the beauty shot |
| Try-on data for the four worn pieces | their product pages don't expose try-on, so the panel shows "View product" only |
| Clean campaign export (no burned-in subtitles) | subtitles are cropped off today (loses ~13% of frame) |
| Soundtrack usage confirmation | the campaign's own soundtrack is used for music + Play Film |

To add a model: put the GLB in `media/catalogue/`, set `model` on the product in
`config/party-girl.products.json`, and give its scene item real rotation in
`config/party-girl.scenes.js`. Material names follow QWEEN's viewer convention
(`m*` metal, `d*` diamond, other codes gems — add new codes to `GEMS` in
`js/engine/ProductStage.js`).
