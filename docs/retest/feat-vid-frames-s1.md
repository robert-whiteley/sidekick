# Retest: fast frame embedder (feat/vid-frames-s1)

Not tried on a phone: written from the code. The three model files must be downloaded (the app
fetches them when the live camera starts, on Wi-Fi), so the release `models-frames-1` has to be
published first (see the PR).

| Do                                                                                                                                                                                 | Pass                                                                                                                           |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Settings: live camera on, Wi-Fi, wait a minute; look for the three files (`tinyclip-39m-vision-int8.onnx`, `tinyclip-39m-text-int8.onnx`, `clip-bpe-merges.txt`) in the model list | all three present (the app status screen lists photo text and memory search models; these are not shown yet)                   |
| Film a desk for 5 minutes                                                                                                                                                          | log `[frame] embedded in N ms (fast)`, N at most 300 on a cool phone, p95 at most 800 when hot (the S1 DEVICE row)             |
| Same, with the chat model loaded and a question asked                                                                                                                              | frames still journalled with fast vectors during the answer's hold: none made while the answer runs (`held`), made again after |
| Timeline after the 5 minutes                                                                                                                                                       | frames appear as before (moments of kind frame, with pictures and place); no crash on the new insert path                      |
| Camera with the fast files deleted                                                                                                                                                 | frames journalled as before (EmbeddingGemma only); no error                                                                    |
| Covered lens for a minute                                                                                                                                                          | the frames' `dark` is high (the quality numbers are in `frame_meta`)                                                           |
