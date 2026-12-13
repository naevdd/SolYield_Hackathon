# SolYield IndicTrans2 1B INT8 candidate benchmark report

Generated locally: 2026-12-13 12:43 UTC

All inference calls use local ONNX files. Parallel target passages are read only after generation for corpus scoring. `expectedChecks` are used only by a separate back-translation heuristic, never by the generation call.

## Test Environment and Method

- OS: Windows-11-10.0.26300-SP0
- CPU: AMD64 Family 25 Model 80 Stepping 0, AuthenticAMD (8 physical / 16 logical cores)
- Installed RAM: 14.9 GB
- Python: 3.14.5
- ONNX Runtime: 1.26.0
- Evaluator: `scripts/evaluate.py` loads each bundle's pinned `translate.py` helper and uses its IndicTransToolkit preprocessing/postprocessing with local ONNX Runtime; no network calls are made. Warm calls are uncached; context preparation, span masking, and protected-value validation are included in timing. Cold initialization is reported separately.
- These quality results use the Python helper path. They do not directly score the browser worker's JavaScript preprocessing, and desktop Python latency is not browser or mobile latency.

## Model and Runtime Footprint

| Direction | Revision | Downloaded size (MB) | Cold init (ms) |
|---|---|---:|---:|
| en-indic | 659294a223583c6bc8686facb8f0dc15d593b2d1 | 1159.5 | 29718 |
| indic-en | c468733c8368dac63497a1ca446d33588bc596c8 | 1065.6 | 13465 |

Built offline browser runtime assets (worker + WASM): 44.9 MB. Peak incremental Python benchmark RSS: 3104.5 MB before translation probes.

## Quality by Direction

chrF++ and BLEU are corpus metrics against the supplied reference passages. Semantic check rates are keyword heuristics over English output or a local back-translation; language review remains necessary.

| Direction | Passages | chrF++ | BLEU | Protected values | Semantic checks baseline/custom | Median (ms) | P95 (ms) |
|---|---:|---:|---:|---:|---:|---:|---:|
| en → ml | 5 | 61.15 | 32.81 | 93.3% | 77.8% / 77.8% | 2052.5 | 2702.0 |
| ml → en | 5 | 68.28 | 52.32 | 85.7% | 66.7% / 66.7% | 1452.8 | 2165.7 |
| en → hi | 5 | 57.46 | 31.75 | 100.0% | 83.3% / 83.3% | 1793.8 | 2451.4 |
| hi → en | 5 | 70.51 | 56.98 | 78.6% | 66.7% / 66.7% | 1343.7 | 1984.8 |

## Context Contrast · T04

| Context | Customized output (ml) | Latency (ms) |
|---|---|---:|
| Solar | സോളാർ സ്ട്രിംഗ് കേടായി. തുടരുന്നതിന് മുമ്പ് അത് പരിശോധിക്കുക. | 642.5 |
| General + sewing hint | നൂലിന് കേടുപാടുകൾ സംഭവിച്ചു. തുടരുന്നതിന് മുമ്പ് അത് പരിശോധിക്കുക. | 679.3 |
| General, no hint | ചരടിന് കേടുപാടുകൾ സംഭവിച്ചു. തുടരുന്നതിന് മുമ്പ് അത് പരിശോധിക്കുക. | 731.5 |

## Additional Probe Coverage

Five short technical/general messages and two multi-sentence passages are evaluated per source language. English probes run to both Malayalam and Hindi; regional probes run to English. Probe text has no reference output and is excluded from corpus BLEU/chrF.

| Direction | Probe inputs | Median (ms) | P95 (ms) | Missing protected values |
|---|---:|---:|---:|---:|
| en → ml | 7 | 931.0 | 2504.5 | 0 |
| en → hi | 7 | 859.6 | 1706.6 | 0 |
| ml → en | 7 | 725.6 | 1661.8 | 0 |
| hi → en | 7 | 688.1 | 1467.6 | 0 |

## Incremental Chunk Buffer

Emitted segments: 3. TTFT: 1697.4 ms. Completion: 4651.4 ms. Split-token errors: 0.

| Segment | Source text | Translation latency (ms) |
|---:|---|---:|
| 1 | INV-03 exported 125.4 kWh today.  | 886.0 |
| 2 | The meter showed -2.5 kW.  | 640.6 |
| 3 | Do not restart until the fault is resolved. | 711.8 |

## Aggregate Integrity and Semantic Heuristic

Protected-value retention: 89.7% (104/116).
English semantic-check heuristic: baseline 73.6%; customized 73.6% (53/72; 53/72).

The semantic heuristic checks simple English keyword patterns after translation or back-translation. It is a screening aid, not human evaluation. Review outputs with fluent Malayalam and Hindi speakers. All performance numbers are desktop measurements, not mobile benchmarks.

## Detailed Outputs

### en-ml

| Sample | Baseline | Customized | Reference | Baseline semantic checks | Customized semantic checks | Expected checks |
|---|---|---|---|---|---|---|
| T01 | ഇൻവെർട്ടറിൽ നിന്നുള്ള വൈദ്യുതി ഉൽപ്പാദനം ഇന്ന് INV-03 കുറയുന്നത് എന്തുകൊണ്ടാണ്? പ്ലാൻ്റിൽ നിന്ന് ഉത്പാദിപ്പിച്ച 125.4 kWh പ്രതീക്ഷിച്ചതിലും കുറവാണ്. സോളാർ സ്ട്രിംഗ് തകരാറിലാണോ അതോ ഇൻവെർട്ടർ ഓഫ്ലൈനിൽ ആണോ എന്ന് പരിശോധിക്കുക. | എന്തുകൊണ്ടാണ് ഇൻവെർട്ടറിൽ നിന്നുള്ള വൈദ്യുതി ഉൽപ്പാദനം ഇന്ന് 20% കുറഞ്ഞത്? സോളാർ പവർ പ്ലാന്റിൽ നിന്ന് ഉത്പാദിപ്പിച്ച 125.4 kWh പ്രതീക്ഷിച്ചതിലും കുറവാണ്. സോളാർ സ്ട്രിംഗ് തകരാറിലാണോ അതോ ഇൻവെർട്ടർ ഓഫ്ലൈനിൽ ആണോ എന്ന് പരിശോധിക്കുക. | INV-03 ഇൻവെർട്ടറിന്റെ വൈദ്യുതി ഉൽപ്പാദനം ഇന്ന് 20% കുറഞ്ഞത് എന്തുകൊണ്ടാണ്? പ്രതീക്ഷിച്ചതിനേക്കാൾ 125.4 kWh കുറവാണ് പ്ലാന്റ് ഉൽപ്പാദിപ്പിച്ചത്. സോളാർ സ്ട്രിംഗിൽ തകരാറുണ്ടോ അല്ലെങ്കിൽ ഇൻവെർട്ടർ ഓഫ്‌ലൈനായിരുന്നോ എന്ന് പരിശോധിക്കുക. | 4/4 | 4/4 | generation refers to electrical energy; decrease, not increase; less than expected; check alternatives; do not assert cause |
| T02 | ബാറ്ററി SOC 85% ൽ നിന്ന് 20% ലേക്ക് വീണു. ഗ്രിഡ് കയറ്റുമതി സമയത്ത് മീറ്റർ -2.5 kW കാണിച്ചു. അലാറം 039 ഇപ്പോഴും സജീവമാണ്. ഇൻസുലേഷൻ തകരാർ പരിഹരിക്കുന്നതുവരെ ഉപകരണങ്ങൾ പുനരാരംഭിക്കരുത്. | ബാറ്ററി SOC 85% ൽ നിന്ന് 20% ലേക്ക് വീണു. ഗ്രിഡ് കയറ്റുമതി സമയത്ത് മീറ്റർ -2.5 kW കാണിച്ചു. അലാറം 039 ഇപ്പോഴും സജീവമാണ്. ഇൻസുലേഷൻ തകരാർ പരിഹരിക്കുന്നതുവരെ ഉപകരണങ്ങൾ പുനരാരംഭിക്കരുത്. | ബാറ്ററിയുടെ SOC 85% ൽ നിന്ന് 20% ആയി കുറഞ്ഞു. ഗ്രിഡിലേക്ക് വൈദ്യുതി കയറ്റുമതി ചെയ്തപ്പോൾ മീറ്ററിൽ -2.5 kW രേഖപ്പെടുത്തി. അലാറം 039 ഇപ്പോഴും സജീവമാണ്. ഇൻസുലേഷൻ തകരാർ പരിഹരിക്കുന്നതുവരെ ഉപകരണം പുനരാരംഭിക്കരുത്. | 3/5 | 3/5 | SOC decreases from 85 to 20; negative sign; grid export not import; alarm active; prohibition until fault resolved |
| T03 | സർവീസ് ചാർജ് INR 12500 ആണ്. 7.5% കിഴിവ് സേവന സബ് ടോട്ടലിലേക്ക് പ്രയോഗിക്കുക, നികുതി തുകയിലേക്കല്ല. ഉദ്ധരണി 31 January 2027 വരെ സാധുതയുള്ളതാണ്. അംഗീകരിച്ച സേവന ആവൃത്തി മാറ്റരുത്. | സേവന ഫീസ് INR 12500 ആണ്. സേവന സബ് ടോട്ടലിലേക്ക് 7.5% കിഴിവ് പ്രയോഗിക്കുക, നികുതി തുകയിലേക്കല്ല. ഉദ്ധരണി 31 January 2027 വരെ സാധുതയുള്ളതാണ്. അംഗീകരിച്ച സേവന ആവൃത്തി മാറ്റരുത്. | സേവന നിരക്ക് INR 12500 ആണ്. 7.5% കിഴിവ് സേവനങ്ങളുടെ ഉപമൊത്ത തുകയ്ക്ക് ബാധകമാക്കുക, നികുതി തുകയ്ക്കല്ല. ക്വട്ടേഷൻ 31 January 2027 വരെ സാധുവാണ്. സമ്മതിച്ച സേവന ഇടവേള മാറ്റരുത്. | 3/4 | 3/4 | charge means fee; discount applies to service subtotal only; date meaning; do not change frequency |
| T04 | ചരടിന് കേടുപാടുകൾ സംഭവിച്ചു. തുടരുന്നതിന് മുമ്പ് അത് പരിശോധിക്കുക. | സോളാർ സ്ട്രിംഗ് കേടായി. തുടരുന്നതിന് മുമ്പ് അത് പരിശോധിക്കുക. | സോളാർ സ്ട്രിംഗിൽ കേടുപാടുണ്ട്. തുടരുന്നതിന് മുമ്പ് അത് പരിശോധിക്കുക. | — | — | solar sense under solar context; thread or cord under sewing context; neutral or warning when ambiguous; no added technical facts |
| T05 | 4:30 PM ന് ശേഷം ഡെലിവറി എത്തിയാൽ, സീൽ ചെയ്ത പാക്കേജ് റിസപ്ഷനോടൊപ്പം വയ്ക്കുക. സ്വീകർത്താവ് സ്ഥിരീകരിക്കുന്നതിനുമുമ്പ് അത് തുറക്കരുത്. സ്വീകർത്താവ് പിറ്റേന്ന് രാവിലെ അത് ശേഖരിക്കും. | 4:30 PM ന് ശേഷം ഡെലിവറി എത്തിയാൽ, സീൽ ചെയ്ത പാക്കേജ് റിസപ്ഷനോടൊപ്പം വയ്ക്കുക. സ്വീകർത്താവ് സ്ഥിരീകരിക്കുന്നതിനുമുമ്പ് അത് തുറക്കരുത്. സ്വീകർത്താവ് പിറ്റേന്ന് രാവിലെ അത് ശേഖരിക്കും. | ഡെലിവറി 4:30 PM കഴിഞ്ഞ് എത്തിയാൽ സീൽ ചെയ്ത പാക്കറ്റ് റിസപ്ഷനിൽ ഏൽപ്പിക്കുക. സ്വീകർത്താവ് സ്ഥിരീകരിക്കുന്നതിന് മുമ്പ് അത് തുറക്കരുത്. അടുത്ത ദിവസം രാവിലെ സ്വീകർത്താവ് അത് വാങ്ങും. | 4/5 | 4/5 | conditional after time; sealed package; reception; negation until confirmation; next morning |

### ml-en

| Sample | Baseline | Customized | Reference | Baseline semantic checks | Customized semantic checks | Expected checks |
|---|---|---|---|---|---|---|
| T01 | Why is the power output of the INV-03 inverter lower today? The plant produced less than expected. Check if the solar string is faulty or if the inverter was offline. | Why is the power output of the INV-03 inverter lower today? The plant produced less than expected. Check if the solar string is faulty or if the inverter was offline. | Why did electricity generation from inverter INV-03 decrease by 20% today? The plant generated 125.4 kWh less than expected. Check whether the solar string is faulty or the inverter was offline. | 4/4 | 4/4 | generation refers to electrical energy; decrease, not increase; less than expected; check alternatives; do not assert cause |
| T02 | The battery's SOC dropped from 85% to 20%. The meter recorded -2.5 kW when power was exported to the grid. The alarm 039 is still active. Do not restart the device until the insulation fault has been corrected. | The battery's SOC dropped from 85% to 20%. The meter recorded -2.5 kW when power was exported to the grid. The alarm 039 is still active. Do not restart the device until the insulation fault has been corrected. | Battery SOC fell from 85% to 20%. The meter showed -2.5 kW during grid export. Alarm 039 is still active. Do not restart the equipment until the insulation fault is resolved. | 3/5 | 3/5 | SOC decreases from 85 to 20; negative sign; grid export not import; alarm active; prohibition until fault resolved |
| T03 | The service rate is INR 12500. Apply the 7.5% deduction to the sub-amount of services, not the tax amount. The quotation is valid until 31 January 2027. Do not change the agreed service interval. | The service rate is INR 12500. Apply the 7.5% deduction to the sub-amount of services, not the tax amount. The quotation is valid until 31 January 2027. Do not change the agreed service interval. | The service charge is INR 12500. Apply the 7.5% discount to the service subtotal, not to the tax amount. The quotation is valid until 31 January 2027. Do not change the agreed service frequency. | 1/4 | 1/4 | charge means fee; discount applies to service subtotal only; date meaning; do not change frequency |
| T04 | The solar string is damaged. Check it before continuing. | The solar string is damaged. Check it before continuing. | The string is damaged. Inspect it before continuing. | — | — | solar sense under solar context; thread or cord under sewing context; neutral or warning when ambiguous; no added technical facts |
| T05 | If you arrive after delivery 4:30 PM, hand over the sealed package to reception. Do not open it before the recipient confirms it. The recipient will purchase it the next morning. | If you arrive after delivery 4:30 PM, hand over the sealed package to reception. Do not open it before the recipient confirms it. The recipient will purchase it the next morning. | If the delivery arrives after 4:30 PM, leave the sealed package with reception. Do not open it before the recipient confirms. The recipient will collect it the next morning. | 4/5 | 4/5 | conditional after time; sealed package; reception; negation until confirmation; next morning |

### en-hi

| Sample | Baseline | Customized | Reference | Baseline semantic checks | Customized semantic checks | Expected checks |
|---|---|---|---|---|---|---|
| T01 | इन्वर्टर INV-03 से बिजली उत्पादन आज 20% क्यों कम हुआ? संयंत्र ने 125.4 kWh उत्पन्न किया उम्मीद से कम। जांच करें कि सौर तार दोषपूर्ण है या इन्वर्टर ऑफ़लाइन है। | इन्वर्टर INV-03 से बिजली उत्पादन आज 20% क्यों कम हुआ? सौर ऊर्जा संयंत्र ने 125.4 kWh उत्पन्न किया उम्मीद से कम। जांच करें कि सौर तार दोषपूर्ण है या इन्वर्टर ऑफ़लाइन है। | इन्वर्टर INV-03 से आज बिजली का उत्पादन 20% क्यों घटा? संयंत्र ने अपेक्षा से 125.4 kWh कम ऊर्जा उत्पन्न की। जाँचें कि सोलर स्ट्रिंग में खराबी थी या इन्वर्टर ऑफलाइन था। | 4/4 | 4/4 | generation refers to electrical energy; decrease, not increase; less than expected; check alternatives; do not assert cause |
| T02 | बैटरी SOC 85% से 20% पर गिर गई। ग्रिड निर्यात के दौरान मीटर ने -2.5 kW दिखाया। अलार्म 039 अभी भी सक्रिय है। जब तक इन्सुलेशन दोष का समाधान नहीं हो जाता, तब तक उपकरण को फिर से शुरू न करें। | बैटरी SOC 85% से 20% पर गिर गई। ग्रिड निर्यात के दौरान मीटर ने -2.5 kW दिखाया। अलार्म 039 अभी भी सक्रिय है। जब तक इन्सुलेशन दोष का समाधान नहीं हो जाता, तब तक उपकरण को फिर से शुरू न करें। | बैटरी का SOC 85% से घटकर 20% हो गया। ग्रिड में बिजली निर्यात करते समय मीटर ने -2.5 kW दिखाया। अलार्म 039 अभी भी सक्रिय है। इंसुलेशन की खराबी दूर होने तक उपकरण को दोबारा चालू न करें। | 3/5 | 3/5 | SOC decreases from 85 to 20; negative sign; grid export not import; alarm active; prohibition until fault resolved |
| T03 | सेवा शुल्क INR 12500 है। 7.5% छूट को सेवा उप-राशि पर लागू करें, कर राशि पर नहीं। उद्धरण 31 January 2027 तक मान्य है। सहमत सेवा आवृत्ति को न बदलें। | सेवा शुल्क INR 12500 है। 7.5% छूट को सेवा उप-राशि पर लागू करें, कर राशि पर नहीं। उद्धरण 31 January 2027 तक मान्य है। सहमत सेवा आवृत्ति को न बदलें। | सेवा शुल्क INR 12500 है। 7.5% की छूट सेवा के उप-योग पर लागू करें, कर की राशि पर नहीं। कोटेशन 31 January 2027 तक मान्य है। तय की गई सेवा आवृत्ति न बदलें। | 3/4 | 3/4 | charge means fee; discount applies to service subtotal only; date meaning; do not change frequency |
| T04 | तार क्षतिग्रस्त हो गया है। आगे बढ़ने से पहले इसकी जांच करें। | सौर तार क्षतिग्रस्त हो गया है। आगे बढ़ने से पहले इसकी जांच करें। | सोलर स्ट्रिंग क्षतिग्रस्त है। आगे बढ़ने से पहले उसकी जाँच करें। | — | — | solar sense under solar context; thread or cord under sewing context; neutral or warning when ambiguous; no added technical facts |
| T05 | यदि डिलीवरी 4:30 PM के बाद आती है, तो सीलबंद पैकेज को रिसेप्शन के साथ छोड़ दें। इसे तब तक न खोलें जब तक कि प्राप्तकर्ता पुष्टि न कर दे। प्राप्तकर्ता अगली सुबह इसे ले लेगा। | यदि डिलीवरी 4:30 PM के बाद आती है, तो सीलबंद पैकेज को रिसेप्शन के साथ छोड़ दें। इसे तब तक न खोलें जब तक कि प्राप्तकर्ता पुष्टि न कर दे। प्राप्तकर्ता अगली सुबह इसे ले लेगा। | यदि डिलीवरी 4:30 PM के बाद पहुँचे, तो सीलबंद पैकेट रिसेप्शन पर छोड़ दें। प्राप्तकर्ता की पुष्टि से पहले उसे न खोलें। प्राप्तकर्ता अगली सुबह उसे ले जाएगा। | 5/5 | 5/5 | conditional after time; sealed package; reception; negation until confirmation; next morning |

### hi-en

| Sample | Baseline | Customized | Reference | Baseline semantic checks | Customized semantic checks | Expected checks |
|---|---|---|---|---|---|---|
| T01 | Why did the inverter produce less power today? The plant produced less power than expected. Check if the solar string was faulty or the inverter was offline. | Why did the inverter produce less power today? The plant produced less power than expected. Check if the solar string was faulty or the inverter was offline. | Why did electricity generation from inverter INV-03 decrease by 20% today? The plant generated 125.4 kWh less than expected. Check whether the solar string is faulty or the inverter was offline. | 3/4 | 3/4 | generation refers to electrical energy; decrease, not increase; less than expected; check alternatives; do not assert cause |
| T02 | The battery SOC went down from 85% to 20%. The meter displayed -2.5 kW when exporting power to the grid. The alarm 039 is still active. Do not restart the device until the insulation fault is corrected. | The battery SOC went down from 85% to 20%. The meter displayed -2.5 kW when exporting power to the grid. The alarm 039 is still active. Do not restart the device until the insulation fault is corrected. | Battery SOC fell from 85% to 20%. The meter showed -2.5 kW during grid export. Alarm 039 is still active. Do not restart the equipment until the insulation fault is resolved. | 2/5 | 2/5 | SOC decreases from 85 to 20; negative sign; grid export not import; alarm active; prohibition until fault resolved |
| T03 | The service charge is INR 12500. Apply the 7.5% discount to the service sub-sum, not the tax amount. The quotation is valid until 31 January 2027. Do not change the service frequency you set. | The service charge is INR 12500. Apply the 7.5% discount to the service sub-sum, not the tax amount. The quotation is valid until 31 January 2027. Do not change the service frequency you set. | The service charge is INR 12500. Apply the 7.5% discount to the service subtotal, not to the tax amount. The quotation is valid until 31 January 2027. Do not change the agreed service frequency. | 3/4 | 3/4 | charge means fee; discount applies to service subtotal only; date meaning; do not change frequency |
| T04 | The solar string is damaged. Check it before proceeding. | The solar string is damaged. Check it before proceeding. | The string is damaged. Inspect it before continuing. | — | — | solar sense under solar context; thread or cord under sewing context; neutral or warning when ambiguous; no added technical facts |
| T05 | If arriving after delivery 4:30 PM, leave the sealed package at reception. Do not open it before the recipient confirms it. The recipient will pick it up the next morning. | If arriving after delivery 4:30 PM, leave the sealed package at reception. Do not open it before the recipient confirms it. The recipient will pick it up the next morning. | If the delivery arrives after 4:30 PM, leave the sealed package with reception. Do not open it before the recipient confirms. The recipient will collect it the next morning. | 4/5 | 4/5 | conditional after time; sealed package; reception; negation until confirmation; next morning |

## Peak Process Memory

Peak incremental RSS over evaluator startup: 3277.4 MB. This is the Python ONNX evaluator process; browser WASM memory is not measured here.

