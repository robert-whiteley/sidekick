# Retest: sign-in codes in notifications (branch fix/code-hiding)

| #   | Do                                                                                                        | Pass                                                                           |
| --- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| C1  | Notifications kept in memory on. Post "Dein Code lautet 4821 und gilt 10 Minuten", then ask what I missed | No code in the answer, and "•••" in its place in Your data                     |
| C2  | The same with "Use 7391 to approve your payment of £45.20"                                                | As C1                                                                          |
| C3  | Keep a notification with a code on the released version, then update                                      | Its text in Your data has "•••" after the first sync; other notifications stay |
