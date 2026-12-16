# xLogicWeb

xLogicWeb is the logic analyzer in xEskWeb. Open the Logic instrument to capture
the eight ESK digital inputs, inspect waveforms and decode protocols on your laptop.
The viewer runs in your browser. [Open xEskWeb](https://alambe94.github.io/xLogicWeb/)

### Name a board on the LAN

With board firmware 0.41.0 or later, open the board address, select **Connect device**
on Home, expand **Network**, enter a **Board name** such as `lab-bench`, and
select **Save to board**. USB supports the same workflow starting with 0.40.0.
Keep Ethernet connected. The viewer applies the new name, verifies the advertised
name, and saves the setting in the board EEPROM. If another board already uses
the name, the result includes the suffix the board selected for this LAN.
Open the displayed address on the same LAN, for example
`http://lab-bench.local:5555/`. A `.local` name resolves only on the board's own subnet. Firmware 0.59.2 and later also sends the name in its DHCP request, so a DHCP server that registers client names in DNS makes the plain name reachable across subnets.
The name takes effect immediately. **Restart board** is a separate action for
an idle board. Any connected client on a trusted lab LAN can request either operation.
**Rename on this laptop** in the Windows chooser changes the local display name.

The viewer builds on Sipeed SLogicWeb. **Other analyzer** opens the USB chooser for
compatible Sipeed devices. [Upstream project](https://github.com/sipeed/SLogicWeb)

## USB Home and Bridge

You can inspect [xBridgeWeb](https://alambe94.github.io/xLogicWeb/?view=bridge)
from any laptop that can open the viewer. Choose a protocol and prepare its command before connecting. To run it,
connect a compatible board over USB on Home in that tab, or open the board name on the LAN for Ethernet I²C and UART.

On the hosted xEskWeb Home page, choose **Connect via USB** and select the ESK
application device. Home displays its identity, boot ID, firmware and advertised
features. Open **xLogicWeb** for capture or **xBridgeWeb** for active bus tools.
Both use the device selected on Home during this tab session. In Logic, select
**xBridgeWeb** in the toolbar to keep the bus controls and waveform visible together.
You can also choose **Open Logic in a new tab** or **Open Bridge in a new tab** on Home.
Each tab uses its own USB connection. Choose the same board in both tabs.

Run becomes available when the selected board and browser support the chosen protocol.

| Tool | Operation |
| --- | --- |
| I²C | Enter the unshifted 7-bit address in hex, from `0x08` to `0x77` (8–119 decimal). **Write then read** sends a repeated START between the write and read. Use **Scan bus** only where read probes are safe. Select 100 or 400 kHz, or keep the default. These controls require USB with 0.59.x firmware or a local Ethernet helper advertising scan and speed support. |
| UART | Choose baud, data bits, parity and stop bits, then **Open UART port** and select the serial port belonging to the same board. Enter hex bytes to transmit. The receive display retains the latest 256 bytes. Close the port to release it or change framing. |
| SPI | Select mode and clock. **Transmit and receive** exchanges the entered MOSI bytes for the same number of MISO bytes under one CS0 assertion. **Receive** clocks 1–1,020 bytes using the selected MOSI fill byte (default `00`). For a target that needs a command before returning data, send the command and dummy bytes together using **Transmit and receive**. |
| CAN | Select a nominal bitrate. **Internal loopback** verifies a standard classical CAN frame and its controller echo. **Send frame** and **Listen for one frame** use the external bus and require a transceiver and an active peer. On this USB profile, stop Logic capture before using CAN because channel control also claims interface zero. |
| GPIO | Configure an output mask and its initial high bits, then write levels on those configured outputs. Both values use hex. **Stop and release outputs** drives the held pins low. |
| PWM | Choose an advertised timer, A/B outputs, a period in ns or frequency in Hz or kHz, and duty in percent. **Apply and start PWM** shows the realized frequency and duty from the timer. Applying new settings stops and restarts the timer. Stop and release when finished. |

### SK-AM64B connector mapping

From firmware 0.59.0, the perfboard routes I2C2 to J1.1 SDA and J1.3 SCL.
UART TX/RX use J1.5/6, CAN RX/TX use J1.2/4, and SPI MOSI/MISO/SCLK/CS0
use J2.1/3/5/6. GPIO bits 0-7 follow J3.1-8 in order.

| Timer | A | B |
| --- | --- | --- |
| PWM/0 | J3.8 | J3.7 |
| PWM/1 | J3.3 | J3.5 |
| PWM/2 | J3.4 | J3.6 |
| PWM/3 | J3.1 | J3.2 |

For the mixed harness select PWM/0, A, kHz, 100 and 25% duty for D7.
Release the output before switching to GPIO. For an empty I2C bus use
100 kHz, D0 SDA, D1 SCL and a falling edge on D0. Expect no acknowledged
addresses. The requested bus speed may differ from the measured waveform.
Check pull-ups before connecting real devices.

On SK-AM64B firmware 0.50.x through 0.58.x, GPIO bits 0–7 map to J4 pins **15, 7, 16, 18,
32, 33, 29, 31**, in that order. Bits 4–7 share their fixed-direction output
pins with **PWM/0 A, PWM/0 B, PWM/1 A, PWM/1 B**. Release the current owner
before changing a pin's function. Earlier firmware maps bits 0–6 to J4 pins
15, 7, 16, 18, 22, 37, 13. Check the wiring for bits 4–6 when upgrading.


For the older onboard EEPROM fixture only, use address 51, write 00 00 and
read four bytes. On that earlier fixture,
D0 is SCL and D1 is SDA. In Logic, choose USB, 41.67 MS/s, 65,536 samples,
and a falling edge on D1. Click Capture. When Logic is waiting for the edge,
run the four-byte combined read in the Bridge tab. Inspect the finite capture
with the I²C decoder. Select the assigned channels and check the address,
repeated START and four returned bytes. The seven-bit address is `51` in both
directions. The controller ends the last read byte with a NACK and STOP.

## Analyze a stopped capture

The **Capture** sidebar groups **Edges**, **Trigger**, **Glitch filter**, and **Search**. Use **« »** to step through the selected channel at the current zoom. **Logic → Analyze** opens pulse-width **Search** after opening a file or stopping a capture. These tools support the ESK four- and eight-channel layouts. [Try the analysis demo](https://alambe94.github.io/xLogicWeb/?view=logic&example=analysis) to open the example with D3 pulse search selected, or [download the synthetic trace](https://alambe94.github.io/xLogicWeb/examples/esk-analysis.sr).

- **Pulse search** finds a complete high or low pulse strictly shorter or longer than the selected width. Cancel interrupts a running scan. Previous and Next keep the zoom and highlight the pulse. In the example, search D3 for a high pulse shorter than 50 ns. The match is 40 ns at sample 65,534.
- **Glitch filter** sets the minimum retained width per channel. Pulses at the cutoff survive. Apply 50 ns to D3 in the example and compare it with clean SCL on D0. The waveform, event search and protocol decoders use the filtered signal. **Reset** clears the selected channel’s filter. Saved samples and exports retain the original data.
- Use **Decoders** for protocol events. In the demo, choose I²C with SCL on D0 and SDA on D1, or UART with RX on D2 at 1M baud.

Numeric fields accept decimal multipliers in the displayed unit. For example, enter `1M` for 1,000,000 or `1.5K` for 1,500. The field’s limits still apply.

## ESK xLOGIC over USB

With both recording options off, **Samples** is the capture length. **Record** disables Samples and keeps data until Stop or the storage limit. **Loop** uses the same Samples field as the number to retain, accepts values such as `1M`, and keeps acquiring after the window fills. Stop freezes the most recent samples in chronological order for inspection and reopening. Loop and Record are mutually exclusive and apply to USB. The Windows recorder stores packed 500 MS/s data at two samples per byte. Browser loops use one byte per sample. In **Settings → Storage**, set the Loop RAM limit in MiB (default 256, 0 uses disk only). Before Start, the Capture panel shows the duration, sample-buffer size and destination. A loop that fits stays in RAM until Save or Discard. **Save → Save to recordings** archives the entire retained window. A larger loop writes directly to the archive. The archive limit applies to saved recordings, independently of the RAM limit. The browser's space estimate is for this site and profile on disk. Unsaved browser RAM loops expire when their tab closes. Unsaved native RAM loops expire when the local recorder exits.

**Settings → Storage** controls the recording budget for the current browser origin or the local Windows recorder. The native launch limit also applies. Existing recordings count toward the budget. A loop overwrites only its own oldest samples.

Open xEskWeb directly in Chrome or Edge using HTTPS or localhost. Connect the ESK
application USB cable, open **xLogicWeb**, press **Capture**, and select the board.
Open the **Capture** panel by clicking the capture summary above the channel labels.
Choose a **Sample rate** and enter the number of **Samples** to retain. The default is
100K (100,000 samples) on boards with configurable capture depth. After each capture you can change either field and capture again in the same tab.
On USB and Ethernet, enter a whole number or use decimal K, M and G suffixes.
For example, `100K` means 100,000 samples and `5G` means 5,000,000,000 samples.
Ethernet counts must fit the capacity advertised by the board.
The viewer remembers your USB selection until the device disconnects or you change it on Home.

At 41.67, 83.33, 166.67 and 333.33 MS/s the board samples all eight inputs.
At 500 MS/s, boards advertising finite eight-channel USB capture offer D0–D7
by default for counts up to and including `2G` (2,000,000,000 samples), subject to board capacity.
Enter a count such as `1.5G`. The board records in DDR and downloads all eight
channels over USB. Choose a four-channel bank to enable **Record** or **Loop**.
Above `2G`, choose D0–D3 or D4–D7. The bank updates as you edit the count. Longer eight-channel downloads
use this browser profile’s disk archive. Stop during download to inspect the received prefix.
Choose D0–D3 or D4–D7 for packed USB capture, streaming, or the packed trigger.
With compatible firmware, choose a finite sample count and a rising or falling
edge in **Capture → Trigger**. At 41.67, 83.33, 166.67 and 333.33 MS/s the
board can wait on any D0–D7 input, acquire eight channels in DDR after the
edge, and download the result over USB or Ethernet. The waiting indicator
appears once the board accepts the trigger. Cancel an armed capture to change
the settings and arm again. Packed USB offers its own pretrigger control.

For eight-channel DDR history, choose a rising or falling edge and a supported
rate and sample count. **Pre-trigger buffer** offers 25%, 50% and 75% when
the connection supports that combination.

| Board firmware | Sample rate | Exact sample counts |
| --- | --- | --- |
| 0.45.x | 41.67 MS/s | 1,024 |
| 0.46.x | 41.67 MS/s | 1,024, 100,000, 1,000,000 |
| 0.47.0 or later | 41.67 or 83.33 MS/s | 1,024, 100,000, 1,000,000 |
| 0.49.0 or later | 166.67 MS/s | 100,000 |

For example, enter `100K` and select 25% to mark the edge at sample 25,000.
Enter `1024` for the shortest history window. Entering `1K` requests 1,000
samples and uses ordinary edge capture. Ethernet reports the profiles supported
by the board connector or the installed localhost package.

Earlier firmware offers the two four-channel banks. Select
**Record** for an open-ended USB recording. The sustainable rate depends
on the board, USB link and host storage. After Stop, use the slider to browse the trace.

### Update board firmware

On a viewer provisioned with the team’s public signing key, connect the board and choose **Home → Versions → Check firmware files…**.
Select the downloaded `.appimage` and its matching `.sig` together. The browser verifies the local files and compares the signed
release version with the connected hardware. Older Ethernet connectors need an update to report the board hardware ID.
For a private team build, configure `VITE_ESK_SIGNER_SPKI` with the Base64 DER SubjectPublicKeyInfo and `VITE_ESK_SIGNER_ID`
with the exact key ID from the release authority. The published viewer can run without a configured signer.

Home shows the connected board’s firmware version, the web app’s version and build, and the recorder build when using the Windows app. For a recorder without a release label, the build is the first 12 digits of its executable’s SHA-256. Older Windows helpers may show “Version unavailable”.

When a new web app is ready, choose **Home → Versions → Update web app** after saving your capture. On a provisioned ESK board, firmware updates use the xSDK host CLI and a compatible application image:

```powershell
xeskctl update firmware.appimage --usb
```

For Ethernet, use `xeskctl update firmware.appimage --host <board-IP>`. The updater verifies the inactive slot and reboots the board for a trial. Reconnect on Home to read the running version.

### Native USB recording on Windows

For long laptop captures, download `xEskWeb-Windows-x64.zip` from
[xEskWeb Releases](https://github.com/alambe94/xLogicWeb/releases). Extract it
to a writable folder on an SSD and double-click
`Start xEskWeb.cmd`. The launcher opens xEskWeb Home in your browser. Keep its
console open while recording. For USB, use Chrome or Edge, choose **Connect via
USB**, and select the board once. Logic and Bridge share this selection in the
same tab, including native recordings. Logic also opens saved recordings while
disconnected. In the Windows launcher, expand **Connect via Ethernet** to scan
the local LAN. Select the advertised board or choose **Rename on this laptop**
to remember a name such as `lab-bench` with that recorder folder. The nickname
follows the board's identity across DHCP changes. **Find boards** scans again.
Enter a private or link-local IPv4 address, a single label such as lab-bench,
a `.local` name or one label under an explicitly allowed DNS zone. The port defaults to 5555.
No DNS zones are enabled by default. To use a fully qualified name such as
`scope.lab.example`, set the allowed suffixes before starting the helper.
For example, in PowerShell, replace the example zones with your own.

```powershell
$env:XESK_DHCP_ZONES = 'lab.example,devices.example'
& '.\Start xEskWeb.cmd'
```

Use comma-separated DNS suffixes without wildcards or leading dots.
The packaged helper requires exactly one distinct LAN IPv4 answer and uses
that numeric address for the connection. In a
Windows package with the LAN adapter, **Connect on this laptop** keeps the app
at `127.0.0.1`. Its viewer files come from the package and the helper talks to
the selected board over Ethernet, including when the lab has no internet.
**Open board address** opens the board's one-tab viewer from GitHub Pages and
asks for connection consent. In the hosted viewer, enter the LAN IPv4 address directly. Browsers cannot verify DNS answers without the helper.

Choose the rate and sample count in Logic, then press **Capture** once. The waveform opens when the
requested count is reached, or when you press **Stop**. Counts above 65,536 and
**Record** use the native recorder. Choose **Open → Saved recordings…**
to reopen a trace after restarting. The same list includes recordings saved in
this browser profile at this viewer address.

The recorder writes raw samples directly to the SSD. After recording, the viewer
reads up to 65,536 samples at a time as you move the slider. Four-channel captures
store two samples per byte. With the current native USB helper, capture starts
on a two-second time ruler. Activity fills from the left for 1.5 seconds, then
scrolls with one quarter of the plot ahead of the newest summarized samples.
A horizontal line means the channel held its level throughout that interval.
A band means both levels occurred. Each summary includes every recorded sample.
Stop freezes the overview. Choose **Discard** beside **Capture** to delete the
displayed recording after inspection. Scroll up over activity to zoom around the pointer,
or click it to inspect the original samples immediately. Older native helpers
use the rolling raw-sample preview.
Starting the next capture offers **Save**, **Discard** and **Cancel**. Save
keeps the full native recording in **Saved recordings**. Discard frees its
space before acquisition. Cancel keeps the waveform open for inspection.
Press **Stop** to inspect the recording, select an **Edge channel**, and use
**Previous edge** or **Next edge** to highlight a transition at the current zoom.
The guide labels the channel and direction and marks the edge on its waveform.
For **Record**, the native recorder uses the free space on the recording
drive at capture start and reserves 1 MiB for metadata. A requested sample count
must fit in that space. **Open → Saved recordings…** shows available space,
any configured archive quota and each trace's size. Use **Delete recording** to reclaim space.
Hover over the recording duration to read the recorder's completion note.
With the current SK-AM64B application,
Stop can leave additional samples on the board or in pending USB reads. A
count-limited recording can still contain the full requested sample count.

To launch from source, build the viewer, then run this with Python 3.9 or newer
and a compatible Windows recorder on a machine with the ESK application USB connected.

```powershell
py -3 dev/esk_native.py --dist dist --recorder C:\ESK\xlogic_capture.exe --store D:\ESK\recordings
```

On Pages or in the Windows viewer, choose **Logic → Settings → Storage → Recording archive limit (GiB)**.
Enter a whole number and save. The helper remembers it for that recording folder.
To set a ceiling for a launch, run `& ".\Start xEskWeb.cmd" --archive-limit-gib 8` in PowerShell.
The same flag works with the Python helper. Clearing the field and saving uses the launch ceiling,
or available drive space when no ceiling was supplied. Stop an active recording before editing
the limit. Lowering it preserves existing recordings and restricts subsequent captures.
Use `--serial SERIAL` to select a particular board. The hosted viewer continues
to offer WebUSB and Ethernet. The optional PulseView client and sigrok-cli share a Windows ZIP
on the [PulseView fork's releases page](https://github.com/alambe94/pulseview/releases/tag/xsdk-bundle-22).

## ESK xLOGIC over Ethernet

On Home, choose **Connect via Ethernet** and enter the board IP, or open the
board IP directly on port 5555. Connect to the board, open **xLogicWeb**, and
select an advertised sample rate and press **Capture**. Finite Ethernet capture
offers eight inputs at the rates advertised by the board. The standard rates
are 41.67, 83.33, 166.67 and 333.33 MS/s. Compatible boards also offer 500 MS/s
on D0–D7. The Windows LAN adapter can use this rate with firmware 0.42.0 and
later when the board advertises the 500 MHz finite profile. When opening the board
address directly, its embedded connector must also advertise 500 MS/s. Earlier
single-rate connectors offer 333.33 MS/s. Enter a sample count or choose
**Max** beside Samples for the selected rate.
Open xBridge in the Logic toolbar for Ethernet I²C. On boards advertising Ethernet UART
(firmware 0.48.0 or later), choose **UART**, set the line settings to match the
peripheral, then choose **Open UART port**. Enter hex bytes and choose **Send bytes**.
Received bytes appear in the UART receive field. **Close UART port** releases the
port so another client can claim it.
The bus and Logic use independent sessions. The board collects the requested
samples first. As blocks arrive, the waveform fills from left to right across
the requested time span. A shaded band marks activity within that interval.
Long captures download to browser storage. Stop keeps the samples received so
far; use the time slider to inspect their edges. Earlier launchers provide
65,536 samples in a single reply.
For continuous recording use the USB connection on the hosted viewer.
After Stop, use the time slider to browse the disk recording.

For the development bridge on a trusted LAN, run the bridge on a computer with the built viewer, Python
and the xSDK host tools. The phone only needs a browser on the same network.

```sh
python dev/esk_lan.py --dist dist --xsdk /path/to/xSDK --bind <host-lan-ip> --locator tcp://<board-ip>:5555 --device-id <board-device-id> --board sk-am64b
```

Open the printed `/esk.html` URL and choose **Capture**.
Each request acquires a new eight-channel record using the board's TCP service.
The capture title includes the board timestamp in ticks. Acquisition uses the
same finite profile as USB. The bridge releases the board after each request.
Anyone who can open the bridge on the LAN can request a capture.

### Open from the board

On current firmware, open the board IP to see xEskWeb Home in one tab. Select **Connect device** to read its identity and features. Choose **xLogicWeb** and then **Capture** for a waveform. Returning to Home preserves the capture. The board handles local WebSocket requests and the viewer loads from GitHub Pages. If the viewer is unavailable, reconnect to the Internet and select **Retry**. Firmware with the older **Open xEskWeb** button continues to pair through its launcher tab. For USB, open the hosted viewer directly.

### Board-origin viewer

When the full viewer files are served at the board's numeric HTTP origin, open the viewer with `?esk=board` and choose **Capture**. It uses the board's existing `/control.mjs` and `/finite.mjs` and its same-origin `/api/capture` WebSocket. Each capture acquires and releases LOGIC/0. The current small firmware dashboard does not include the full viewer files. Opening the public Pages site alone does not enable Ethernet capture against a board IP.

## Record and reopen ESK logic

For live eight-channel recording, open the HTTPS viewer directly in desktop Chrome, enter Logic, choose a rate, then a fixed sample count, **Loop**, or **Record**, press **Capture** and choose your xESK device. **Stop** ends acquisition and finishes pending disk writes. The status shows saved samples and the additional samples transmitted at the stop boundary. A storage backlog or device error ends recording and reports the failure. You can reopen the committed prefix.

Open the HTTPS viewer directly, enter Logic and select **Open → Saved recordings… → Import a .sr session**. Choose an eight-channel sigrok `.sr` file, optionally set a recording limit in MiB, and select **Record**. Replay follows the file's sample rate and can slow down while browser storage drains. The Logic display shows up to the latest 65,536 samples. **Stop** finishes pending writes.

To inspect saved data, choose the recording, enter a zero-based first sample and select **Reopen**. Close the recording controls to inspect that window in Logic. Recordings occupy local browser storage for this site and profile until you delete them or clear site data.

## Features

- Single, Repeat and Loop capture with digital and qualified analog triggers, pre-trigger
  and a conservative, link-aware default rate.
- Analog rows from the ADC module with a declared gain, V/div, autoset and a graticule
  that follows the row height.
- 130+ sigrok decoders (Pyodide), a searchable results list and CSV/TXT export.
- Open `.sr` and `.lwcap`; save `.lwcap`, `.sr`, `.vcd` and `.csv`.
- Installable offline app (service worker), plus a single-file portable build.
- English, 简体中文, Français and Русский.

## Development

```bash
npm install
npm run dev          # http://127.0.0.1:5173/
npm run dev:lan      # HTTPS on the LAN (WebUSB needs a secure context); run `npm run cert` first
npm test             # type-check and every offline self-test
npm run build        # production build into dist/
npm run dist && npm run check:portable   # single-file portable build and its smoke test
```

The product and engineering contracts are in `docs/ARCHITECTURE.md` and `docs/DESIGN.md`;
deployment notes are in `docs/DEPLOY.md`.

## License

GPL-3.0-or-later. See [LICENSE](LICENSE) and [NOTICE.md](NOTICE.md) for third-party
components, including the sigrok decoders.

Copyright (C) 2026 Sipeed Co., Ltd. and contributors.

## Acknowledgements

SLogicWeb grew out of [logicweb](https://github.com/tralamazza/logicweb), the browser logic
analyzer for the SLogic16 U3 written by Daniel Tralamazza. Thank you for the original
design and code.

Protocol decoding uses [sigrok](https://sigrok.org/) decoders, and the device protocol was
cross-checked against the sipeed-slogic-analyzer driver in libsigrok.
