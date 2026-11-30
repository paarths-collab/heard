# Demo video assets

Live demo: https://heard-phi.vercel.app/

[Back to Heard](../README.md) · [Judge walkthrough](../docs/setup/judges.md) · [Narration script](SCRIPT.md)

## Chosen hardware illustration

![Heard switch box presentation illustration](heard-switch-box-illustration.png)

**Use [heard-switch-box-illustration.png](heard-switch-box-illustration.png) in the video.** This is the selected cream-background illustration. It explains the three-button concept; it is not a photo of hardware we assembled. Its small board markings are not an exact assembly reference.

| File | Purpose |
| --- | --- |
| [heard-switch-box-illustration.png](heard-switch-box-illustration.png) | Selected presentation image |
| [heard-arduino-circuit.png](heard-arduino-circuit.png) | Alternative simulator-style illustration; not an actual simulator screenshot |
| [Exact wiring SVG](../public/firmware/wiring.svg) | Wiring diagram to accompany the firmware pin table |
| [Firmware circuit definition](../firmware/heard-switch/diagram.json) | Importable Wokwi circuit definition |
| [SCRIPT.md](SCRIPT.md) | Narration draft; check claims against the recorded demonstration |

Suggested caption: **“Three accessible buttons: SELECT, NEXT and HELP. Try the firmware in Heard's Hardware Lab without USB hardware.”**

Show Hardware Lab working alongside the illustration. The actual wiring is SELECT → D2, NEXT → D3, HELP → D4, with each switch's other contact connected to GND. HELP requires a one-second hold. [Assembly and protocol](../firmware/README.md)

## Recording checklist

1. Start with who Heard helps and a selected reply being spoken.
2. Show real Device AI and Cloud AI results if both are ready; retain their source labels.
3. Demonstrate the core workflow, memory and Hardware Lab using the current build.
4. Keep the public YouTube video within three minutes, with English narration or subtitles.
5. Label illustrations and simulation honestly. Do not imply a physical hardware trial or a two-device caregiver test that was not recorded.

The [judge guide](../docs/setup/judges.md#verification-and-limits) lists remaining checks. The [official FAQ](https://firebasehybridaihackathon.devpost.com/details/faqs) describes submission requirements.
