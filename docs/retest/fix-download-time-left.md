# The setup download: time left, and a stall

| Row | Do                                                                                                         | Expect                                                                                                                     |
| --- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| D1  | **phone or emulator** Fresh install on a slow connection (under 1 MB/s). Note the time left after a minute | It fits the speed: size left divided by the speed of the last half minute. It does not say "Less than a minute left" early |
| D2  | **phone** During the download, keep Wi-Fi connected but cut the router's internet for a minute             | "The download has stalled. Sidekick keeps trying." or "Waiting for an internet connection…"; it goes on by itself after    |
