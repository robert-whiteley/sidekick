# A general question while a file stays attached

Attach a PDF of a page or more with the paperclip, ask one question about it, and leave it attached
("Stop asking about this" stays above the field for every row).

| Row | Do                                                                                                     | Expect                                                                                                                                                                  |
| --- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1  | **phone or emulator** Ask six general questions that have nothing to do with it, in two languages      | At least five are answered as in a chat with no file, none with "It does not say." Log: `[decide] nothing to do with the attached file: answered without it`            |
| G2  | **phone or emulator** Then ask three things the PDF says                                               | Each is answered from the PDF, which is still attached. Log: `[decide] about the attached file`                                                                         |
| G3  | **phone or emulator** Ask three things about it that it does not say (a price, a name, a phone number) | Each says that it is not there; nothing is made up and nothing is looked up online                                                                                      |
| G4  | **phone or emulator** After a general answer, ask a follow-up to it ("and how old is it?")             | It follows the general answer, not the PDF                                                                                                                              |
| G5  | **phone or emulator** Ask for a timer, then "Summarise this"                                           | The timer is set; the summary is of the PDF                                                                                                                             |
| G6  | **phone** Time G1 and G2 from Send to the first word, the second question of each kind onwards         | G2 is at most 2 s slower than the build before; G1 is no slower than the build before. The first question after an update may wait while the new check's prompt is read |
