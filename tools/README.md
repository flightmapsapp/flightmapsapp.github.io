# Flight Maps tools

Used by Claude after each Emirates flight briefing. Nothing here is secret; flight data is only ever committed encrypted.

1. `make_map.py spec.json map.html` fills `map_template.html` with one flight (see the docstring for the spec format).
2. `build_app.py add map.html <fid> <title> <YYYY-MM-DD> <route> <times> --brief brief.html --chart chart.svg --pdf Briefing.pdf`
   encrypts the map, the briefing page and the PDF for every device in `devices.json`, and updates `flights.json`.
   Plaintext stays outside the repo (`$FM_PLAIN`, default `/home/claude/flightmaps_plain`).
3. `build_app.py device FMKEY1.<id>.<n>` adds a device code sent from the app (public key) and re-encrypts what is held in plaintext.
4. Commit and push; the `Publish site with live weather` workflow deploys and refreshes `wx/latest.json` (METAR, TAF, US D-ATIS, international SIGMETs) every 15 minutes.

`live_wx.js` is injected into every map page (live weather, new-TAF flags, SIGMET layer, NOTAM-area taps).
`world_path.txt` is the world coastline/border path (Natural Earth 1:110m via world-atlas, public domain), rebuilt by `world_land.py countries-110m.json`.

## Rebuilding after app changes
`build_app.py add` keeps a copy of each flight's source map (`<fid>.src.html` in the plaintext folder).
`build_app.py rebuild` re-wraps every flight from that source, so changes to `live_wx.js` or the page wrapper reach existing flights.
Flights added before this change have no source copy: re-run `add` for them with a map built by `make_map.py` (brief and PDF are kept).

## FIR boundaries
`tools/fir_path.txt` and `tools/fir_labels.json` come from the VATSpy data project (github.com/vatsimnetwork/vatspy-data-project, CC BY-SA 4.0), simplified with `tools/fir_lines.py Boundaries.geojson`. They are community (VATSIM) outlines: approximate, not official. `build_app.py` injects them into every map. FIR entry times come from the OFP's ATC flight plan (spec `firs`).

## Runways
`tools/runways.json` (runways of 6000 ft or more, true headings, thresholds, elevation) for every airport in the OM-C table comes from OurAirports (public domain): `python3 tools/runways.py <ourairports-data clone> <omc.xlsx>`. `build_app.py` injects the entries for each flight's fields. In a field's view the app shows the runway in use from live traffic (arrivals/departures aligned with a runway within 25 NM, last 20 min, polled every 30 s while open), a head/crosswind table from the latest METAR with the wind-favoured runway, RVR/RWY mentions in the METAR, and runway closures found in the briefing NOTAMs.

## Deleting flights
- **On a device:** each flight card has a **Delete** button. It hides the flight on that device only and removes its saved map, briefing and PDF from the device. "Show deleted" under the list brings them back (they download again on the next update). Hidden flights are kept in `localStorage` (`fm_hidden`).
- **From the site, for everyone:** `python3 tools/build_app.py remove <flight-id | f/xxxx.json>` deletes the encrypted files and the plaintext copies, then rebuilds `flights.json`. Old versions stay in git history (encrypted).

## Original OFP
- `add ... --ofp <package.pdf>` stores the original LIDO package with a new flight; `python3 tools/build_app.py ofp <flight-id> <package.pdf>` attaches it to a flight already in the app. It is sealed like everything else (`f/<id>o.json`).
- `ofp.html?f=f/<id>.json` shows it with pdf.js (`lib/pdfjs`, Apache 2.0, legacy build for iPad Safari): pages render only near the screen, ＋/− zoom, search across all pages, Share to open it in another app. Works offline.

## Home-screen route map and sky
- `add ... --spec spec.json` (or `build_app.py spec <flight-id> spec.json` for an existing flight) stores the route waypoints `[lat, lon, EET min]` in the sealed meta (`pts`). The next/last flight card draws them over `lib/world_path.txt` (same projection as the map) and moves the aircraft along them by EET from the takeoff time in the times string.
- The card's colours follow the sun elevation at the aircraft (before takeoff: departure; after landing: destination): day, low sun, twilight, night with stars.
- With no upcoming flight, the most recent flight is shown as "Last flight".

## Brand (Nightfall)
- Symbol: `lib/nightfall.svg` (the Earth's limb at night with the route climbing over it); app icons `icon-180/192/512.png` are rendered from it.
- Wordmark: "FLIGHT MAPS" in Inter Display ExtraLight, letter-spacing .42em, embedded in `index.html` as a 3 KB WOFF subset (A–Z only). Inter is under the SIL Open Font License 1.1.
- Launch screen: shown once per app session on the home screen.

## Briefing button
- Quick-jump tabs under the viewer bar find each section heading in the PDF text (briefing sections; OFP, ATC FPL, dispatch, weather, NOTAM groups and charts in the package) and highlight the section you are reading.
- The Briefing buttons (home cards, rows, and "Briefing ›" on the map) open the briefing **PDF** in the same pdf.js viewer: `ofp.html?f=f/<id>.json&d=brief`. Flights without a stored PDF fall back to the HTML briefing page (`flight.html?...&v=brief`).
- pdf.js 6 extracts text with `for await` over a ReadableStream, which iPad Safari does not support. `lib/pdfjs/rs-poly.js` adds it (loaded before pdf.js, and in the worker via `lib/pdfjs/worker-boot.js`). Without it, search and the quick-jump tabs fail on the iPad only.

## Offline references
Reference PDFs (e.g. the OM-C oceanic / NAT contingency pages) appear under **Reference** on the home screen and open in the same viewer as the OFP, with search and section tabs, and are saved for offline use. They are encrypted per device like flights.
- Add or replace: `python3 tools/build_app.py ref <name> "<title>" <file.pdf>` (plaintext kept in the plaintext folder as `ref_<name>.pdf`, index in `refs.json`).
- Optional 5th argument: section tabs, `"8.1.6.1:TAF table,8.1.7:Fuel policy"` (section number as it starts a heading line, then the chip label). Stored in the sealed meta; `ofp.html` makes a chip per section found. Without it a reference keeps the old tabs (or the oceanic defaults).
- A tab can also point at a page: `@28:PS G325 PURPA` (for scanned/chart PDFs with no text layer).
- Current references: `dard` (NH DARD Rev 34, page tabs), `oceanic` (OM-C 12.4 / NAT), `oma8` (OM-A ch 8 Rev 36), `oma7` (OM-A ch 7 Rev 36). Tab lists for oma7/oma8 are in the private store CLAUDE.md.
- Remove: `python3 tools/build_app.py ref-remove <name>`.
- The section tabs for references are the OM-C heading regexes in `ofp.html` (`RF?[...]`).

## Company FIR rules on the map
Each map gets the OM-C FIR transit rules for the FIRs in its flight plan (`var OMCR`, from the private `omc_fir.json`; path via `FM_OMC`, default /home/claude/work/omc_fir.json) and their outlines (`OMCP`, from `tools/fir_poly.json`, built by `fir_lines.py` from VATSpy, approximate). Both go only inside the encrypted page. In `live_wx.js` (last section):
- amber outline and "⚠ FIR" tag for rule FIRs; tap opens the Rules tab at that rule;
- position box: "⚠ Next rule FIR … in …" or "⚠ In …", with min FL and dispatch items;
- DP banner (top left): one brief amber line per rule FIR you are in ("⚠ In ORBB Baghdad · min FL260 · exit 0:35") or entering within 30 min ("⚠ OSTT Damascus in 0:03 · min FL260"), at most two; tap opens the Rules tab;
- alert banner 10 min before entry and while inside — live with GPS or CLK, and also when the slider is moved there (marked "[slider EET …]"), using the normal Seen/Notify;
- DIV and Nearest: notes and tags from `divout` (diversions outside the FIR) and `excl` (fields not available while transiting);
- Rules tab: every rule in time order with status (passed / in FIR / in h:mm), key points and the full OM-C text.
Rules with `info` get no outline or banner. After a new `omc_fir.json`, run `build_app.py rebuild`.

## OM-A fuel policy in the Fuel tab
Specs carry `cfg.frf` (final reserve, t) and `cfg.altf` (alternate fuel, t) from the OFP FRSV/ALTN lines. The Fuel tab compares the projected landing fuel with alternate + final reserve (OM-A 8.3.7.2.1) and final reserve (MINIMUM FUEL / MAYDAY FUEL, 8.3.7.4–5). With GPS or CLK on, an alert reminds you when no fuel check has been logged for 60 min (8.3.7.1).

## Escape procedures (OFP depressurisation diversions)
- Per flight, after `cfg.dps` is in the spec and before `make_map.py`: `python3 tools/escape.py <spec.json> <ofp.txt>`. It reads each "*** DEPRESSURISATION DIVERSION ***" block and adds `esc` (before/after: OFP wording, kind back/fwd/pts, escape airport, fix positions from the OFP waypoints, `miss` for fixes with no position) to each DP. Check the printout for MISSING fixes.
- Map (live_wx.js): the escape that applies at the current position is drawn bold dashed magenta (back/forward along the route gets a wide band), the others faint; "ESC <ICAO>" label. The DP box shows one line: "⛑ Escape now: … · NM ~time · after DP: …" (the Before/After text moves to the tab). Tapping it, or a DP diamond, opens the **Escape** tab: the OFP wording, distance and time from the position (planned TAS, no wind, joining the procedure at the leg nearest the aircraft), highest OFP MORA on filed-route legs (legs off the route flagged "check the chart"), the escape field's briefed and live weather, and every DP's before/after.
- Where the escape follows the filed route before leaving it (e.g. EK15: on route to BKZ, then left onto ~233° to LGAV), the app works out the leave point and turn: the DP box says "on route to BKZ, then L → LGAV", the map rings the turn fix with "↰ L 49° → LGAV 233°", and the tab explains it. The OFP's "turn left/right" gives the side of the escape field, not the heading change at the DP.
- Once the aircraft passes that leave fix along the filed route (e.g. BKZ on EK15, MAKOL on EK21), the escape is no longer drawn or shown in the DP box; the Escape tab says no procedure is in force and points to Nearest/DIV. Faint lines are drawn only for DPs still ahead.
- The tab bar scrolls sideways on narrow phones.

## NH DARD charts on the route
- `cfg.dard` = {file, title, rev, charts:[{p, c, t0, t1}]} (written by the private `scripts/dard_match.py <spec> <ofp.txt> --html dard.html --write`; only when the route meets a Northern Himalayan DARD airway).
- Map: from 15 min before each chart's segment until its end, the DP box shows "⛰ NH DARD: <chart> · chart p.N ›", which opens the Reference PDF at that page with tabs for the Preamble, Legend and this flight's charts; its back button returns to the map. The Escape tab lists all the flight's charts.
- `ofp.html` takes `p=<page>` (open at a page) and `back=flight.html?f=…` (back button goes to the map).

## RAIG Appendix H1/H2 (drift-down and depressurisation strategies)
- Reference `raigh` (H2 first, then H1, so the heading tabs find the right pages).
- `tools/escape.py` also reads "### DRIFTDOWN DIVERSION ###" blocks into `cfg.ddps` (engine-failure DPs, a separate sequence from the depressurisation DPs), the drift-down TOW validity into `cfg.ddv` = [valid t, ETOW t], and the Reference link into `cfg.raig`.
- Escape tab: under the escape in force, the RAIG meaning of that kind of instruction (fuel for the return/continue "as long as fuel permits"; nominated field when fuel won't reach origin/destination; keep the planned track while assessing) and the level-off rule (highest of MGA, MTCA, 10,000 ft). Cards for drift-down DPs (when present) and RAIG key points (TOW validity, O2 dispatch minima, NH note) with a button to the reference.

## A380 FCOM Limitations
- Reference `fcomlim` (page tabs: wind, speeds, weights, autoland, CAT II/III, O2, TAWS…). `escape.py` writes `cfg.fcom` (file id) for the links.
- Field view: an "A380 wind limits" box under each field's weather with the live (or briefed) wind, amber edge at 30 kt or more, and an "FCOM ›" button to the wind-limits page.

### NH DARD escape routes on the map (cfg.dard.v)
`python3 /home/claude/scripts/dard_routes.py <spec.json>` (after `dard_match.py --write`) reads the chart data kept in the
private store (`dard/routes.json`: decision positions, FMS ESCRT routes with fix levels, alternate distances, on-airway
levels, no-fly zones, notes; `dard/fixes.json`: fix positions, OFP or measured from the chart) and writes `cfg.dard.v`.
The map draws on-airway levels, decision positions (red triangles), no-fly zones, every escape route faintly, and the
group in force in bold green from the aircraft, with fix levels and alternate distances. The DP box names the group in
force; the Escape tab (or a DARD tab when the flight has no OFP DPs) lists every route. **DARD** toggle in the button column
(`fm_dard`). Group in force: the nearer of the last position passed (its "after" group) and the next one (its "before" group).
Plain-language "What to do now" (`window.dardDo`): turn back or carry on (with the turn side when a group has `turn`, e.g. west of track at GOT30), the ESCRT to the nearest alternate without adverse weather, minimum levels fix by fix, other options with weather, and the next change. Short form in the DP box; full card at the top of the tab, where the position and group in force are highlighted and the rest dimmed.

### Devices: names, opt-in, removal
- `build_app.py device <code> [NAME] [--optin]`: add a device. `--optin` = it gets the app and its config only; no flight or reference until shared.
- `build_app.py share|unshare <NAME|id> <flight id | ref:<name> | all-refs>`: give or take away one item for an opt-in device.
- `build_app.py device-refs <NAME|id> all|shared`: an opt-in device gets every Reference document (all) or only shared ones.
- `build_app.py device-remove <NAME|id>`: drop a device and re-encrypt everything without it. `device-name <id> <NAME>` names an existing one; `devices` lists them.
- Names and share lists are kept only in the plaintext folder (`devices_meta.json`), never in the repo. The home screen on an opt-in device shows "No flights shared with this device yet" instead of the set-up box.

## Flight Study (oma/, OM-A trainer)
A separate home-screen app, "Flight Study", at `/oma/` (own icon, manifest, service worker and key store) for studying OM-A: spaced-repetition flashcards, quiz rounds, and "Where is it?" questions built from the manual's section headings. Scores stay on each device (`localStorage`), with a backup code to move them.
- Cards are sealed per device like flights, but with the trainer's own device list `oma/devices.json` (codes start `OMKEY1.`; an iOS home-screen app keeps its own key store, so Flight Maps codes don't carry over).
- `python3 tools/build_oma.py device <OMKEY1.id.key>` adds a device and re-seals `oma/data.json`; `device-remove <id>`, `devices`, `build`.
- Plaintext cards: `$FM_PLAIN/oma_trainer.json` (private store `plain/`), never in this repo.

## Traffic icons and press-and-hold airspace
- Traffic is drawn as small top-down aeroplanes (`tfPlane`, rotated to track, coloured as before); own aircraft larger, pink, ringed. Each has an invisible ~16 px tap circle; a tap opens the aircraft nearest the finger (`tfNear`, within 24 px).
- Press and hold the map (~0.55 s, no drag) or right-click: `#aspop` card with the FIR(s) at that point (all VATSpy outlines `FIRA` + names `FIRN` from `tools/fir_names.json`, injected by `build_app.py`), on-route EET/Z and status from `FIRS`, OM-C rules (`OMCR`, button opens the Rules tab via `window.rlShowFM`) and NOTAMs for that FIR. If a SIGMET covers the point, the card first asks: Airspace details or each SIGMET (opens `sgShow`). The FIR outline is highlighted while the card is open; a tap elsewhere closes it.
- `fir_names.json` was built from VATSpy.dat `[FIRs]` (first name per boundary, ATC words stripped, India/China sector names mapped to the FIR).

## Diversion time rule
All diversion times in the map (Quickest D/A1/A2 and ETPs via `tTo`, the DIV tab, the Escape tab) use the pilot's rule `divMin(d, gs)` at the top of `live_wx.js`: ground speed (wind-corrected cruise TAS, GPS or planned GS) until 130 NM from the field, then 27 min to touchdown; inside 130 NM pro rata (d/130 × 27). Change `DIVR` to adjust.

## Sunrise and sunset along the route
- Last section of `live_wx.js`. Sun altitude along the planned track (`at(t)`) at the time base in use (planned takeoff, or CLK/GPS via `nowMs()`), sampled each minute and refined by bisection.
- Sunrise/sunset as seen from the aircraft: sun at −0.833° minus the horizon dip `0.0293·√h(m)`, with a simple altitude profile (climb ~25 min, cruise at the traffic "your level FL" or FL370, last ~27 min descending). With GPS on (altitude above ~1,000 ft), the GPS altitude is held from now to the descent instead, so markers, bar and position box all follow it (recomputed every 5 min of EET or 500 ft change). Civil (−6°) and nautical (−12°) twilight also marked.
- Map: orange sun markers with Z time and EET (small dots for twilight); a day/twilight/night bar under the time slider with a legend; the position box shows the phase, the sun's elevation and the next sunrise/sunset. **SUN** button toggles markers and bar (`fm_sun`).

## iPhone layout (screens up to 600 px wide)
Last section of `live_wx.js` (`isPh()` at the top of the file). Only on narrow screens: map buttons other than +, −, GPS, CLK, DIV and ◎ move into a **☰ Layers** panel (with the field-colour and daylight-bar keys); smaller buttons; map legend hidden; DP box collapsed to one summary line ("DP4 in 2:11 · Quickest DGAA 0:23", ⛑/⚠ markers), tap to expand; position box compact (next FIR / rule FIR lines hidden, tap "▾ more"); when zoomed out (view.s < 2.2) only the next 3 waypoint names and the destination, no FIR entry labels; short sun labels and sun line; satellite at 50 % opacity. Rotating to a wide screen restores the normal layout.

## EA fields in the lists
The Nearest tab and the DIV tab list every field, EA included, in distance order (`nrAll()` = adequate `NR` + `NEA`), with the DIV time (`divMin`) and the METAR (live, else briefing). EA rows get a red edge, a red EA tag and "EA · dire emergency only (not adequate)". The position boxes and "Nearest adequate" stay adequate-only (D/A1/A2/CA), with the red "EA closer" line.

## Zoom safety
The page itself can't be zoomed: viewport maximum-scale=1 (from `build_app.py`) and `touch-action: pan-x pan-y` on html/body. The map keeps its own pinch (`touch-action: none` on the map). An earlier JS version (blocking iOS gesture events and clearing the pinch tracker) made the map glitchy and was removed. Pinch (15 Dec 2026): a primary pointer-down clears the tracker (a lost touch-up can no longer turn a one-finger swipe into a zoom), a third finger is ignored, and the pinch zooms about the midpoint of the two fingers and pans with them.

## Never build from stale copies (15 Dec 2026)
`build_app.py` and `build_oma.py` first pull this repo and run the private repo's `guard.sh`. The guard pulls the private repo and brings the plaintext working copies up to the newest saved version. If a file was changed both here and in another chat, it stops the build. `save.sh` runs the same guard before it copies anything back. Set `FM_NO_GUARD=1` only for tests.

## Offline saving (29 Dec 2026)
- `flights.json` carries a fingerprint (`h`: first 16 hex of SHA-256) for every encrypted file. The home screen downloads only files whose fingerprint differs from the saved copy, next flight first, three at a time, and checks each download. "✓ Saved offline" shows only when all of a flight's files are the newest version.
- `build_app.py` keeps the ciphertext of files whose content and device list are unchanged (`seal_state.json` in the plaintext folder). Adding or removing a device re-encrypts everything, so every device downloads everything once: add several codes together where possible.
- If push protection blocks an `f/*.json` file: `build_app.py rebuild --fresh f/<file>.json` (a plain `rebuild` no longer changes it), amend, push. `--fresh` alone re-encrypts everything. `--seed` was the one-off that recorded the existing files; don't use it otherwise.
