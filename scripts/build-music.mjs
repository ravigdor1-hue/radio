// Build music.json, the ready-made music the player's "מוזיקה מוכנה" window reads.
// Usage: node scripts/build-music.mjs [music.json]
//
// Only sources with clear rights:
//  - The artists' own official YouTube channels (their ids come from Wikidata), played in YouTube's own player.
//  - YouTube's own music charts for Israel and the world, only videos YouTube marks as uploaded and claimed by a content
//    partner.
//  - Music released for free by its makers (Creative Commons / public domain) and kept in the Internet Archive.
// Needs YT_KEY (a YouTube Data API key). Videos that are gone, blocked in Israel or not allowed outside YouTube are dropped.
// From every channel its most watched songs and its new ones are taken. The run prints how many of the 10,000 free units
// a day it used. Exits non-zero on thin data, and the old list stays.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

// name:channel+channel | ...
const ARTISTS = {
  isr: `אייל גולן:UCrI0Slej0fiiwYPhR1EmFBw | עדן בן זקן:UCt927ZDEsYMJL_8PXqMiVhg | נטע ברזילי:UC1-uIm6HCLwNqKpLYVvEE5w | נועה קירל:UC7sHZrh1-mdwyBLq52m1MSw | דודו אהרון:UCcds3S_2CEXAmkJnt89YYww | משה פרץ:UC0ebT4a-IyuY61X8py3nzsg | איתי לוי:UCKw5dh0Q1Y_SvsW4nXnLjcg | עדן חסון:UCFmc1S3LEovsxhK73yi6_gg | הפרויקט של רביבו:UCvqlSAlwZN12ClJknGN78mw | שרית חדד:UC0m-czKbg-tL7J61RDdU1rg | עידן רייכל:UCGwuWQ_oCQfQ4lPASPbCvYg | אליעד נחום:UCgcHxapIymbG9OpM8TZnFAQ | פאר טסי:UCSx_QCA0BUAholvQs8xk4Ww | אושר כהן:UCEvY_JhVK0Z32GAo6uG-_YA | נתן גושן:UCBh-trCMk-XPOP7WgAdkpPg | רון נשר:UC1yHMhxY3IALboFhOhdVrKQ | אנה זק:UC9RDj8ozUQWm4oSsSV_aVHg | חנן בן ארי:UCVOwOs8Cn4Uv0Hc2foG9YCQ | אגם בוחבוט:UC9TW96-3a8_scwVJjo9_PbA | יהונתן מרגי:UCfaKoySauQeHmot6ux9bD9g | מאור אדרי:UCDYRaqbP0BA4E73Ywn6-eVQ | איזי:UCDWDm0IySx-XtnboS8sU4_g | מושיקו מור:UCwkY7ihKy1GuHm3mjVlUORg | ליאור נרקיס:UCY3s7HMWhNRDJNAkgYfilYA | דורון ביטון:UCYICi0girjd6go43k2hp_Ug+UCMYbFrofZBrjSDh6_N871EQ | עידן עמדי:UC094tOrK1m2fdPbYP8-r3Og | עידן רפאל חביב:UCEOWnJ3ilO9lny4HE-7VTkA | רותם כהן:UC0jEnIakk_FYEW6U53ZOmYw | יובל דיין:UCFW5vew-2ydnHjc1ClHnjjg | לירן דנינו:UCvYVVsleioHXLy08I8LmVCQ | בניה ברבי:UCnmHeCs19lkRYyfYqFnf5uA | יוסי שטרית:UC6i5M0Iot4SVg2J8lUnmoCA | אמיר דדון:UC-W3kOxRTeM5TovwSZHNzLQ | אלה לי להב:UCgoBmbaT91LZPunrj6hK4CQ | עדי ביטי:UCeHqg70M2qU7J8t4FoWxZmQ | יגל אושרי:UCVGVeM3hfbTHZhZYhQ9J0Fw | אברהם טל:UCt1pZGu0iP2ZaFJgFQG4pEQ | קרן פלס:UCRqvRikn6-8nFz9alJxwVJA | שירי מימון:UCL-5_85EubYTJ3i22wSxxMQ | אושר ביטון:UCVKwHi_KdIyd09oO8ap3vIA | אביאור מלסה:UCdppiSYLJG1q40iy5-fzHYw | עופר לוי:UC1UFFYLn47DUceGucxjt_gg | מאור אשכנזי:UCbvTfCLjI_mV8tUzhpsE0Bg | הראל סקעת:UCBbOw6LiHmj6L9o_HlMvKKg | רוני דלומי:UCHHSUoWx6tMDTAYTJZU1i-w | עומר אדם:UCgrhjmyvSl5prDJtzzHUTLA | מירי מסיקה:UC7cwmZGtlWPDkkEWsxkZd-Q | עדן מאירי:UCdtuI-3afiKgYjm2s1VfhFw | בת אלה:UCIY4h535BmNO6_71fdmRqTQ | עומרי סגל:UCVhRxiyvueRw4D_H0JEvERg | זהבה בן:UC95TKvf6JyzW-LNGC5ePIfw | חיים משה:UCHycA-V1iwoksZvgUQ3wJoA | מאיה בוסקילה:UC76jXPW8xgqqzi613RXjvzw | ליאורה יצחק:UCiO8Alzk1gE_W9zm9NnNyjw | יסמין מועלם:UCChcglRvQkg5ZIftJsT_MgA | אודיה:UCKTbyJY0d-WRwFrXjBtETQQ | רן דנקר:UCwzFKRbZgqOeyW03-ox1rNg | שיר זוארץ:UC7m3h_ekoGm2KK6bU5DsDQw | דניס לויד:UCsbGfv8K_G1APobRzDdCdTg | אסף אבידן:UCAtSxW7FSDbzZqD-my6UW2A | A-WA:UCDrpKl9yVKjXO92pDIcPfwQ`,
  rock: `שלמה ארצי:UCQHzG2gtNfXp4yo6_I46eCw | עברי לידר:UCeLRLKlZrO2UNadVFPpFEoA+UC4GpcdFxs6SG5ABPrrNA6GA | ברי סחרוף:UCD4WQq6Vmkqosp8ajByJkMw | שלום חנוך:UCO1L4KMd5cirA9uWUILluhw | ריטה:UCVdfA2NtYT8qzjq4uGfCdKA | ארקדי דוכין:UC3cLa9M1i6yyidHTt3n0bCg | אביב גפן:UCem7pt_OUc85xKNQz1jH8JQ | יהודית רביץ:UCJ2cRh7TQXEGnQJnLdbVZkA | יהודה פוליקר:UC7xGia-yPNsbxpQ9cnyvbIg | רמי פורטיס:UCr5Vd-fJ0PpU4IAj-N7S9BA | מאיר בנאי:UCHaf6dsn_DHwEsfzHYPnMXw | אהוד בנאי:UCrtL_-_pCpvOy18ORIN5CmQ | אביתר בנאי:UC9FS2UPpXO-o_NUDm3nTArA | בית הבובות:UC3mVjvonXPDKH7cKKb7HDbg | מוניקה סקס:UC2cJ10pq2t_QnEM741Dfr4g | רוקפור:UC7-vACM5be10Jp7puMA-UMw | דני סנדרסון:UCK0l2UjrEYnmqZhmM2GGYEQ | גידי גוב:UCn5tjlYCFKcle6tjN1xpvAQ | מתי כספי:UCvGWSSEV3HOHFRrIGEmMR_Q | חוה אלברשטיין:UCQ87KyUq4NtYi1NvC5rD5Vw | ירדנה ארזי:UCfKkVkzcyDyYYkPu2La9IZA | עפרה חזה:UCiZg7Rni9hUdT1fKAOJrAIQ | יגאל בשן:UCs74DVYH57DfpTNwWKI4IyQ | יהורם גאון:UC4-xqPxCBSOJKClej1kxo5A | טיפקס:UCgtVsKGzruZ4JAp4CqPUq2A | מיכה שטרית:UCuI5Nw2cfJ_FZSbOsK9LVmw | יזהר אשדות:UCPQiH-NsizBcd7P2sKIBNfA | מוש בן ארי:UCaE52csXY4vWI1SZZ1jIeFA | קרולינה:UCmMsBMY3hwAMPWvUZ3ZJJFg | אחינועם ניני:UCxUz2ZbQtKexsCnCGREJ6pA | שי צברי:UCPGceDFm5ykq8UDMKP4jfyA | הדג נחש:UCXktYAeWz8eRTQQDMKDZVgw`,
  hip: `רביד פלוטניק:UC0riQAluJ24wrH4rZRSC7EA | טונה:UCLCxf465pPOvPkEBJhN0ddg | סאבלימינל:UC8iBlvsHE2uWdTS7vJPn3bw | מוקי:UCnxi9xQjbnfZLm_gCHj_SEg | פלד:UCYmWrmiar124IjwUJwOeeOg`,
  faith: `ישי ריבו:UCHwxQ7twj_VWIPMcJ3Zdyqg | אברהם פריד:UCYCWdJniUxe41JbVwO0_SLA | מרדכי בן דוד:UC_vOeqbvaSt_P5haPc03oNQ | מוטי שטיינמץ:UCjh-noHUsafx_CSiieHNXFg | עקיבא תורג'מן:UCb2w826w2GmMdZBqh8T0wQw | עוזיה צדוק:UCq9GLFO6Oe9x5XgXIRDu4iQ | שולי רנד:UCqvWt8C9EwztYQMvhRUe-xA | אוהד מושקוביץ:UCroZAf3dp3rUxq41e-_4ZCA | בניה ברבי:UCnmHeCs19lkRYyfYqFnf5uA | ששון איפרם שאולוב:UCehDC9d0itf_4Ylpknlh8iA | אלישע בנאי:UCvKpJaSpIMa-Vhds8-nK4ng`,
  kids: `רינת גבאי:UC9SINygB-nKc2bEtvEcBj3A | מיכל הקטנה:UCPCJS9igpTu7COLmoDeMKXQ`,
  pop: `Ariana Grande:UC9CoOnJkIBMdeijd9qYoT_g | Billie Eilish:UCiGm_E4ZwYSHV3bcW1pnSeQ | Taylor Swift:UCqECaJ8Gagnn7YCbPEzWH6g | Ed Sheeran:UC0C-w0YjGpqDXGB8IHb662A | Rihanna:UCcgqSM4YEo5vVQpqwN-MaNw+UC2xskkQVFEpLcGFnNSLQY0A | Katy Perry:UCYvmuw-JtVrTZQ-7Y4kd63Q+UC-8Q-hLdECwQmaWNwXitYDw | Maroon 5:UCBVjMGOIkavEAhyqpxJ73Dw+UCN1hnUccO4FD5WfM7ithXaw | One Direction:UCb2HGwORFBo94DmRx4oLzow+UCbW18JZRgko_mOGm5er8Yzg | Jason Derulo:UCe3yZzUwpmy2eKKmF9svX0Q | Selena Gomez:UCPNxhDvTcytIdvwXWAm43cA | Shawn Mendes:UCAvCL8hyXjSUHKEGuUPr1BA+UC4-TgOSMJHn-LtY4zCzbQhw | Sia:UCN9HPn2fq-NL8M5_kp4RWZQ+UCmKdSrwf1e8coqAzUsrVHZw | Adele:UCsRM0YB_dabtEPGPTKo-gcw | Miley Cyrus:UCn7dB9UMTBDjKtEKBy_XISw+UCdI8evszfZvyAl2UVCypkTA | Charlie Puth:UCwppdrjsBPAZg5_cUwQjfMQ | Demi Lovato:UCZkURf9tDolFOeuw_4RD7XQ | Camila Cabello:UCio_FVgKVgqcHrRiXDpnqbw+UCk0wwaFCIkxwSfi6gpRqQUw | Sam Smith:UCvpDeGlR5wLP9Z3Tb6K0Xfg+UC3Pa0DVzVkqEN_CwsNMapqg | Sabrina Carpenter:UCPKWE1H6xhxwPlqUlKgHb_w | Harry Styles:UCZFWPqqPkFlNwIxcpsLOwew | ZAYN:UC3PdiRW5dUA4V70ueeR1eHA+UCy5FUarBYUHFpPtYVuvzgcA | Lana Del Rey:UCqk3CdGN_j8IR9z4uBbVPSg | Pink:UCE5yTn9ljzSnC_oMp9Jnckg | Halsey:UCOCgB3xd-B-1qAm-hR9OLrA | Bebe Rexha:UC5-gWZXAQqSGVfPHkA7NRiQ | OneRepublic:UCi4EDAgjULwwNBHOg1aaCig+UCQ5kHOKpF3-1_UCKaqXARRg | Anne-Marie:UCBL7ZxVX4GvW4CFiES_-0YA | Ava Max:UCOwgc8DswjoBMuuUU2ScPvQ | Tate McRae:UCQh6LB206jF3JxpCDD-fp5Q | Olivia Rodrigo:UCy3zgWom-5AGypGX_FVTKpg | Tones and I:UCQeiBlCcS4-XGwFjrvDn96w | Lewis Capaldi:UCveFkLdSOUsGwMJEgedO9dQ | Hozier:UCwAam3W_VLfb6mEKPW2nDFg | Benson Boone:UCvILah8hAWYhYOmAG3ZjvBA | Teddy Swims:UCb-ikMqe9iS8GjG7WgGwCrQ | Alex Warren:UCX2Pm1JoWF3chsVOR9e1hbQ | Gracie Abrams:UCwXDwwxNVRXPcPk7ABkakdA | James Arthur:UCV5Gw7GGOMxe6SSF6llp_3Q+UCnPjVVu__eOVZnAnjBiGhKA+UC0TKhJIGrGVZmnEwKBRwfyA | James Blunt:UCUg8KhMXhFxJm-YQzOQ7nPw | Passenger:UCFHtCB_FWXQ8GpjgfYcD8-g | Lukas Graham:UCs8ynQgjoKZblUXosXoeOEQ | Tom Odell:UCw82hVTqhUUGOQIrGcG8HIw | The Script:UC_j_M2YqgSRhLUEyOle8n1Q+UCafVZzwtU8XUWbXGs4LYtdg | John Legend:UCEa-JnNdYCIFn3HMhjGEWpQ | Stromae:UCXF0YCBWewAj3RytJUAivGA | Indila:UCX4EBb-NmxyntI0mQAErHvQ | Rag'n'Bone Man:UCuRwdG_2dvII6VaJPppXqAw+UCgqSlB91jGqWkuym-oNeG9g | Michael Bublé:UCHqQruhGENdmWy_oeH1f8QA | Norah Jones:UCBJtGODWGrM3fdQ0G5E9uAQ+UCM11Z1jQPm07ImX4lqYmwqA | Jonas Brothers:UCFvXnyAhluG3sa6p3eOs_LA | Meghan Trainor:UCkXgEcpoTE4tHsebYBouWpA | Troye Sivan:UCWcrr8Q9INGNp-PTCLTzc8Q`,
  rockw: `Coldplay:UCDPM_n1atn2ijUwHd0NNRQw | Linkin Park:UCZU9T1ceaOgwfLRq7OKFU4Q | Queen:UCiMhD4jzUqG-IgPzUmmytRQ | Metallica:UCbulh9WdLtEXiooRcYK7SWw | Imagine Dragons:UCpx_k19S2vUutWUUM9qmXEg+UCT9zcQNlyht7fRlcjmflRSA+UC0aXrjVxG5pZr99v77wZdPQ | Twenty One Pilots:UCBQZwaNPFfJ1gZ1fLZpAEGw | Guns N' Roses:UCIak6JLVOjqhStxrL1Lcytw+UCJN4c_lZorb_0eyIP_tSS3A | AC/DC:UCB0JSO6d5ysH2Mmqz5I9rIw | Evanescence:UCJeH7gl6PbDVV4DTldIOPOA | Red Hot Chili Peppers:UCEuOwB9vSL1oPKGNdONB4ig | Bon Jovi:UCkBwnm7GOfYHsacwUjriC-w | Nirvana:UCFMZHIQMgBXTSxsr86Caazw | System of a Down:UC7-YMmnc0ppcWmio8t1WdcA | Slipknot:UCOJZ1tna8yj8mAEITPkHNCQ | Rammstein:UCYp3rk70ACGXQ4gFAiMr1SQ | Green Day:UCqC_GY2ZiENFz2pwL0cSfAw | Arctic Monkeys:UC-KTRBl9_6AX10-Y7IKwKdw | Foo Fighters:UCi2KNss4Yx73NG0JARSFe0A | The Killers:UCkhyoTaWKuB-Rdbb6Z3Z5DA+UCjB3CzA-MwHrDzuXGweNiMg+UCneQ7UWyu9USLDgMya6T7IA | Oasis:UCUDVBtnOQi4c7E8jebpjc9Q+UCmMUZbaYdNH0bEd1PAlAqsA | The Cranberries:UCb0vzLwvr7xbJgdqMzejDhw+UCF9i903aeMcvcapmP1bS1oA+UC-kLG-pqsDB3y0jaUyNG2NA | U2:UC4gPNusMDwx2Xm-YI35AkCA | Aerosmith:UCBxdHQVOaZhUOIj_3gt2FYw | Scorpions:UCcvnDgwSH5Dl2b3Bxfz4OCQ | Pink Floyd:UCY2qt3dw2TQJxvBrDiYGHdQ+UCO6LS_5W7vqG9mALDNzSFug | Led Zeppelin:UCaKZA66vM_TUpetUNohmR0A | Pearl Jam:UClQT6Vnsm6BUm0I5kR26EkQ+UCI1tnOMUhNh2QiHTpMrPDbw | Nickelback:UCz8FPpkJMwayyReSDLTX8IQ+UCx5IEfAbL5pqw3fgKgRi6DQ+UC1T4LYUer48KhKlrru13kUg | Måneskin:UCgQna2EqpzqzfBjlSmzT72w | Muse:UC3LW4R3tyil4CmE0lqyXwXg | Iron Maiden:UCaisXKBdNOYqGr2qOXCLchQ | Deep Purple:UChFONkdHg3zrt3zaHmx1bKA | Black Sabbath:UCrx-X329UKv0Y06VhfpFVvw+UCc2JGDorWnjhrXwxo4qXSbA | Korn:UC6ly_u2ufiHGpYzC_28-8zw+UCTGbDM6lZnKFctFA5GOU0Kg | Limp Bizkit:UCCndqRyI-5Zl8Mutlq71ASw+UCXe06VQdj4l_LyuUGh__DQg | Gorillaz:UCfIXdjDQH9Fau7y99_Orpjw | Fall Out Boy:UC2qWxZHgnlwDvcmLqP23jrA | Panic! at the Disco:UColJTBTSGqaaZr5NOk5r3Pg | My Chemical Romance:UCCZGYab5SpD0I7Z5JqJZgww | Avril Lavigne:UC_k8KFBzEf0uQ8LRFSAgSUA | Bryan Adams:UCxuYPUdTZHRZKVRZ1km1plw | Kodaline:UCrhAHTR8NVmdyEmyY-YwCWg | Keane:UC_5iLk7KvfsHW4CIWFyzasg+UCu1raXDJ4jkIiyy_NOUF2QQ | Snow Patrol:UCxzIGPpp-8XdTLY83zTeUXA`,
  hipw: `Eminem:UCfM3zsQsOnfWNUppiycmBuw | Drake:UCByOQJjav0CUDwxCk-jVNRQ | Post Malone:UCeLHszkByNZtPKcaVXOCOQQ | Travis Scott:UCtxdfwb9wfkoGocVUAJ-Bmg | Cardi B:UCxMAbVFmxKUVGAll0WVGpFw | Snoop Dogg:UC-OO324clObi3H-U0bP77dw | Lil Nas X:UC_uMv3bNXwapHl8Dzf2p01Q | Kanye West:UCs6eXM7s8Vl5WcECcRHc2qQ | Kendrick Lamar:UC3lBXcrKFnFAFkfVk5WuKcQ+UCoYfzC2zMlc9M-Odgaf6OSg | Black Eyed Peas:UCBFaOy1_APEXEyA6Gws_Y1g | Jay-Z:UCN-sc1xJr-QQNj_uNIM9wTA+UC_Bf08Y-3m6CMAvTms3EkKg | Macklemore:UCXYRdIXDdeZIf816EWAr5zQ | Dr. Dre:UCmHhviensDlGQeU8Yo80zdg | 2Pac:UCMIdeeBjp_60Jv7ROpRxK6Q | Will Smith:UCKuHFYu3smtrl2AwwMOXOlg | Usher:UCaNrhBiXsXIM2epDl_kEzgQ | Ne-Yo:UCvtkFm0XlCLqyvtP7UpqAoA+UCa5R55NSXiWAZWi9997XYvg+UCOHN2Rba82QVQTLJ3Gumx_g | J. Cole:UCnc6db-y3IU7CkT_yeVXdVg | Megan Thee Stallion:UCKrdjiuS66yXOdEZ_cOD_TA | Tyla:UC8HOgNWipVorrlBH8oN2R-A | Shaggy:UCBtln7sL3FYAY6ePguz9sNg`,
  dance: `Martin Garrix:UC5H_KXkPbEsGs0tFt8R35mA | The Chainsmokers:UCq3Ci-h945sbEYXpVlw7rJg | Kygo:UCCFJeI-2sT_cWgz-QJRgbCw+UCYpVqLSvfseUqb2URAkexlw | Zedd:UCPNokRZ9hacjIQ3IQL6HNUQ | Hardwell:UCPT5Q93YbgJ_7du1gV7UHQQ | Armin van Buuren:UCu5jfQcpRLm9xhmlSd5S8xw | Clean Bandit:UCvhQPdeTHzIRneScV8MIocg+UCdZLr2GYlZMZOQDPdH3J1Lw | Jonas Blue:UCBIzPk0lne1w22jZR3LA36g | Robin Schulz:UCLVVBWrp9jw4-SYUoU42hcg | Swedish House Mafia:UC5HEq5U--O5nn134mizyCcw+UCtHY_7BXK9Bn3Dp3cjBgCLA | Inna:UCr8RbU-D7iSvpy0ZO-AasoQ | Vini Vici:UCp2F1GDhk-ZGk_ZISqd3ABQ | סקאזי:UCcc4iyzuIRnrv4CgSU6AoKQ | אינפקטד מאשרום:UCrbvoMC0zUvPL8vjswhLOSw+UCOqPalU27ztRNMrL2PD-YAA | אסטריקס:UCsBSMQZsiLprSY6GqhI25Jw | אייס ונטורה:UChfawbJdUuHCTo1q-JG0OCg`,
  retro: `Michael Jackson:UC5OrDvL9DscpcAstz7JnQGA | Madonna:UC81VD6eeuLLSfyY_D-N8sVw | ABBA:UCYPs4y5esNqx6ax1CxZws6Q+UCa_4DcdTB9QfK0LY9-7qWuQ | Whitney Houston:UC7fzrpTArAqDHuB3Hbmd_CQ | Britney Spears:UCgffc95YDBlkGrBAJUHUmXQ | Backstreet Boys:UC1OR2YNQLZJYFdQjFrPWvVw | Spice Girls:UCnGcCZ0hZT6WJxTUZJqtOMA+UCc3_ZthcYkMidoyly5kr83w | George Michael:UCuHROrnQUji4548zGp3TRqQ | Céline Dion:UC_yGU4qz9zAjEWLQxCg9NZQ | Mariah Carey:UCurpiDXSkcUbgdMwHNZkrCg | Elton John:UCcd0tBtip8YzdTCUw3OVv_Q+UCn9i4cdLe14CbsOycTbKMoA | The Beatles:UCc4K7bAqpdBP8jh1j9XZAww | Elvis Presley:UCW6G95TBLCh5SdC-DHDSf5w | Bee Gees:UCD9sCcKXnFxMeuFoNayVxeQ | Boney M.:UCJOXLX2b_uMEct1r5F4PMXQ | Modern Talking:UCmvtGezn6LpfUN1QW0aEaTg | Depeche Mode:UCM-CWGUijAC-8idv6k6Fygw+UC90vR_MFeheV3V6nmjvXIng+UCL2ytWk3Co9Yph7Tp_dZ2lw | Eurythmics:UCyduOPMIl8N6vlyJxRo2v7g+UCYkW00cPFkp1UzYON7XZB2A | Cyndi Lauper:UC8vzbjthwDMK8dAHEte6eMQ | Tina Turner:UCfBkblXPcSNt784AZz5J6AQ | Lionel Richie:UCM3iG_kXUM_9HHVIDI7vEtg+UCqBNd0XhYrv8OFlyr4fufdA+UCW89X8TLyH8GMls2PaRPkjg | Stevie Wonder:UCGD7CfG3JgZF52QpIRivV1Q | Bob Marley:UCAlTDckOOQ2jREOvuCShGbw | The Police:UCuCY8MR9LcAGIXetnKx5SnQ+UC4CnFBpo6Zk8D6bmeXB0MTg+UCbsRGw640UF_F7AIwHW-zmg | Sting:UCwERP8ZAI10RtZIAPsZQDDw+UC9B6c09n61wgu5w6bh1v68Q+UCHhKCdsmx9t-PSqlSfa-VKA | Phil Collins:UC4JeRiQvPQ_nb1BZWjk9QoA | Dire Straits:UC9HKX4sDEYdgDEQTV9iy9yw+UCc4o6gJBS8VQto3ZR5Z_wcw+UCA37MBUzQgLbUHoUQgl-p0g | Eagles:UC49r4GNHHpc-eQ9hmD2Rg6A+UCPTypnDNlOZVnD7MY30_YBw | Fleetwood Mac:UCAb60rVrvVQVfSgrX1UWb0g+UCCzULu3prrEaPvM2ZtkJlYQ | Toto:UCo0VtmTVw5B1nMlzOX8KW1A+UCevVH-AyrGnTDMalq2x5fQQ+UCewH1MBbYlEZMWx3ZUNywyg | Journey:UCCcn1f6IDJyXVNYoiYIGZFw | Roxette:UCjVf2FirkZsEW8LN6nZcnog | Ace of Base:UCansLl8T6imFHqOhfXoAHmg | a-ha:UCeEi1My3KTXHT0SG1JkR9gA | Frank Sinatra:UCJtvg6ZFwzdFdtcHBqetvwg+UC1zsfp3OD8qWQ0HfLbz2TXg | Simon & Garfunkel:UCvj9Q8jeaaXlj2OprcRraaw+UCcIszZPVuroWlLXu4HjZdEw | Leonard Cohen:UCi25ui2o4rPCkC1eyPP1DAQ | Bob Dylan:UCnRI0ay61tY-fKYzzB3fCnw+UCBqkojCXby4zGkWX86FEY7Q | Tracy Chapman:UC-rX_f6vueiRY0E75gBNQ0g | Bruce Springsteen:UCcu7ANuD9J7hnTQCREqIc4Q | Eric Clapton:UCtCOFqqGGGunX71nfZgPQOQ | Santana:UCI7pNDDat9jR8TjgF48aBDA+UCty_FzLdVEPlsUMg1O8eEgA | Christina Aguilera:UCgBN6eQyZPnsApiL1QW44Hg | Robbie Williams:UC3Nho5FPo__hIFbg_UlaCgA | Westlife:UCPH9tUyrdCyygc8xIHJenNQ | Take That:UCCHmFNsh_Sg1QTmF_L62gMg+UC3p0IP1v4OoJOKl-PS5g0_w | Amy Winehouse:UCWsQKPFHQdRMJZSAAzh1Qbg+UCHai12P6Gh7PaIYZGnzyrSA`,
  latin: `Shakira:UCYLNGLIzMhRTi6ZOLjAPSmw | Bad Bunny:UCmBA_wu8xGg1OfOkfW13Q0Q | Daddy Yankee:UC9TO_oo4c_LrOiKNaY6aysA | Karol G:UCZuPJZ2kGFdlbQu1qotZaHw | J Balvin:UCt-k6JwNWHMXDBGm9IYHdsg | Luis Fonsi:UCxoq-PAQeAdk_zyg8YS0JqA+UCLp8RBhQHu9wSsq62j_Md6A | Maluma:UClZuKq2m0Qu-HkopkSBLpEw+UCFkoPRmuxqr37jvGmmpzhzQ | Enrique Iglesias:UC-6czyMkxDi8E8akPl0c7_w | Becky G:UCgtNC51EUSgcZ6kKyVoPxKA | Rosalía:UCQt9awGIFZeldFsATZNeJag | Ozuna:UCjIA3wwhi0QjSOXAZwOXbPA | Rauw Alejandro:UC_Av98lDjf5KvFib5elhpYg | Peso Pluma:UCzrM_068Odho89mTRrrxqbA | Marc Anthony:UCiKsRIULyLr783nNZm-JlAQ | Jennifer Lopez:UCr8RjWUQ_9KYcIPmWiqBroQ | Gipsy Kings:UCMSvtHZgu0-n6ISejwL8rAw | TINI:UCJusEPcWIH9EyYSCqGP-1ew`,
  kpop: `BTS:UCLkAepWjdylmXSltofFvsYQ | Blackpink:UCOmHUn--16B90oW2L6FRR3A | Stray Kids:UC9rMiEjNaCSsebs31MRDCRA | Twice:UCzgxx_DM2Dcb9Y1spb9mUJA+UCCRb6nYKaT8tzLA8CwDdUtw | Rosé:UCBo1hnzxV9rz3WVsv__Rn1g | Lisa:UC35HKvKYPkri4Grd5KXl3wQ | BigBang:UCzw-C7fNfs018R1FzIKnlaA | Psy:UCrDkAvwZum-UTjHmzDI2iIw | IU:UC3SyT4_WLHzN7JmHQwKQZww | Exo:UCzCedBCSSltI1TFd3bKyN6g | Itzy:UCDhM2k2Cua-JdobAh5moMFg | 2NE1:UCnsQjCVzmEd-YvlQZbo6zCg | NewJeans:UCMki_UkHb4qSc0qyEcOHHJw | Le Sserafim:UCs-QBT4qkj_YiQw1ZntDO3g | Got7:UC8HEl74jL3bLLwfDP1OALxw`,
  arab: `Amr Diab:UCpui0-2JqcAcII4ybpB1q3w | Nancy Ajram:UChnf7fs7mlfbzsJpwWnJBYA | Elissa:UCwVXB9hCnLiarr3pZLmnr2w | Tamer Hosny:UC0PClesNONq7W_h1Mvj1z2g | Saad Lamjarred:UC9hJ5XcjHXYjwDOqrlQUuow`,
  calm: `Ludovico Einaudi:UCQxsahIsaO7_nDwVlFRMQiA | Yiruma:UCj16_sROSTrwMSWW88fOJeg | Hans Zimmer:UCJeBQabyLa_FvMxb6G67lkw | Kenny G:UCLP1LFCaIifzrpyUX2o0xiA | Enya:UCNIlkuT0DYEc8aFbv3YcvdQ | Andrea Bocelli:UCb4JB8-ZAeceuR7EPCPOPzg | Diana Krall:UCmDuTCSihguNvttBVS_Yu0A`,
};
// Archive albums: fixed ones, and labels whose most played and newest albums are taken
const ALBUMS = [
  { s: 'lofi', q: 'collection:netlabels AND identifier:DWK* AND licenseurl:*creativecommons*', top: 45, fresh: 10, per: 5 },
  { s: 'classic', ids: ['OpenGoldbergVariations', 'musopen-chopin'], per: 110 },
  { s: 'classic', ids: ['Classical_Sampler-9615'], per: 20 },
  { s: 'jazz', ids: ['Jazz_Sampler-9619'], per: 20 },
  { s: 'jazz', q: 'collection:netlabels AND "o2 label" AND subject:jazz AND licenseurl:*creativecommons*', top: 40, fresh: 5, per: 8 },
  { s: 'ambient', q: 'collection:netlabels AND title:"Stive Morgan" AND licenseurl:*creativecommons*', top: 15, fresh: 3, per: 8 },
  { s: 'ambient', q: 'collection:netlabels AND creator:("Dmitriy Samoylenko" OR "AlmA") AND licenseurl:*creativecommons*', top: 15, fresh: 3, per: 8 },
];
const output = process.argv[2] || 'music.json', KEY = process.env.YT_KEY || '';
const NOW = Math.floor(Date.now() / 1000), DAY = 86400, TOP = 12, FRESH = 4;
if (!KEY) { console.error('no YT_KEY'); process.exit(1); }
const old = existsSync(output) ? JSON.parse(readFileSync(output, 'utf8')) : { songs: [] };
const warn = []; let units = 0;

async function get(url, opt = {}, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { ...opt, headers: { 'User-Agent': 'MediaCenterMusic/1.0', ...opt.headers }, signal: AbortSignal.timeout(60000) });
      if ((r.status >= 500 || r.status === 429) && i < tries) throw new Error(r.status);
      return r;
    } catch (e) { if (i >= tries) throw e; await new Promise(r => setTimeout(r, 2000 * i)); }
  }
}
async function pool(list, n, fn) { const q = [...list]; await Promise.all(Array.from({ length: n }, async () => { while (q.length) await fn(q.shift()); })); }
async function api(path, params) {
  units++;
  const r = await get(`https://www.googleapis.com/youtube/v3/${path}?` + new URLSearchParams(params), { headers: { 'X-Goog-Api-Key': KEY } });
  if (!r.ok) { const j = await r.json().catch(() => ({})); const e = new Error(`YouTube ${path}: ${r.status} ${j.error?.errors?.[0]?.reason || ''}`); e.quota = /quota/i.test(e.message); throw e; }
  return r.json();
}

// ---- names ----
const flat = s => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '');
const JUNK = /\b(official|video|audio|lyrics?|clip|visuali[sz]er|hd|hq|4k|uhd|remaster(ed)?|m\/?v|explicit|clean version|prod|performance|upgrade|videoclip|oficial|clipe?|officiel|version)\b|קליפ|רשמי|אודיו|מילים|פרוד|הפקה|מתוך האלבום|فيديو كليب|ڤيديو كليب|كلمات/i;
const SKIP = /teaser|dance performance|for army|stadium|good morning america|trailer|behind the|making of|making|the making|interview|\bep\.? ?\d|episode|reaction|unboxing|vlog|\blive\b|\bshorts?\b|#|practice|full album|sampler|commentary|karaoke|instrumental|tour\b|snippet|announcement|out now|preview|medley|megamix|rehears|premieres?\b|podcast|backstage|acapella|a cappella|tutorial|greatest hits|playlist|documentary|\bfans?\b|speech|awards?\b|stage cam|fancam|cheering|party\b.*premium|afterparty|chapters|\bq ?& ?a\b|guide|recap|photoshoot|unplugged|top of the pops|in concert|merch|chants|christmas message|happy new year|thank you|part \d|טיזר|מאחורי הקלעים|פרק \d|ראיון|הופעה|לייב|קריוקי|האלבום המלא|מחרוזת|בקרוב|פלייבק|מתוך המופע|פרומו|חי ב|בהופעה|מארח/i;
const tidy = s => s.replace(/[\p{Extended_Pictographic}\uFE0F\u200b-\u200f\u202a-\u202e]/gu, '').replace(/\s+/g, ' ').replace(/^[\s|\-–—:,.•\/\\]+|[\s|\-–—:,•\/\\]+$/g, '').trim();
const HEB = /[\u05d0-\u05ea]/g, IL = ['isr', 'rock', 'hip', 'faith', 'kids'];
// Korean channels are full of clips from the road: there only what is marked as a song counts
const song = (sec, t) => sec !== 'kpop' || /official|\bm\/?v\b|audio|lyric|music video/i.test(t);
// Song and singer out of a video title. names: how this channel's singer is written (letters and digits only)
function parse(t, names) {
  const heb = (t.match(HEB) || []).length > 2;
  let s = t.replace(/[(\[【「]([^)\]】」]*)[)\]】」]/g, (m, x) => JUNK.test(x) || /^\s*(19|20)\d\d\s*$/.test(x) ? ' ' : m);
  if (heb) s = s.replace(/\s(I|l)\s/g, ' | ');
  s = s.replace(/\b(official\s*)?M\/?V\b/gi, ' ');
  const hold = []; s = s.replace(/[(\[][^)\]]*[)\]]/g, m => ` \u0001${hold.push(m) - 1}\u0002`); // brackets are not split
  const back = x => x.replace(/ ?\u0001(\d+)\u0002/g, (m, i) => ' ' + hold[i]);
  const own = x => { const f = flat(back(x)); return !f || names.some(n => n.length > 2 ? f.includes(n) : f === n); };
  const junk = x => JUNK.test(x) && flat(x.replace(new RegExp(JUNK.source, 'gi'), '').replace(/\b(music|the|a|by|full)\b/gi, '')).length < 3;
  const cutDash = x => x.split(/\s+[-–—]+\s*|\s*[–—]\s*|(?<=\p{Script=Hebrew})\s*-\s*(?=[\p{L}'"״])|\s*:\s+/u).map(tidy).filter(x => x && !junk(x));
  let who = '', pick = '', parts = s.split(/\s*[|│\/\\]+\s*/).map(tidy).filter(Boolean);
  if (heb) parts = [...parts.filter(x => /[\u05d0-\u05ea]/.test(x)), ...parts.filter(x => !/[\u05d0-\u05ea]/.test(x))];
  for (const part of parts) {
    const dash = cutDash(part), mine = dash.filter(x => !own(x)); if (!mine.length) continue;
    if (dash.length > 1 && mine.length === dash.length) { who = tidy(back(dash[0])); pick = dash[1]; } else pick = mine[0];
    break;
  }
  // the singer's name is glued to the song: "Name 'Song'"
  s = back(pick || cutDash(parts[0] || t)[0] || t);
  if (heb && (s.match(HEB) || []).length > 2) s = s.replace(/^[A-Za-z][A-Za-z\s.&',\d-]*(?=[\u05d0-\u05ea"'״])|\s[A-Za-z][A-Za-z\s.&',\/-]*$/g, ' ');
  for (const raw of names.raw || []) if (raw.length > 2 && s.toLowerCase().startsWith(raw.toLowerCase() + ' ') && flat(s.slice(raw.length)).length > 1) s = s.slice(raw.length);
  s = tidy(s.replace(/^\s*\([^)]*\)\s*(?=\S)/, '').replace(/(official\s*)?(music|lyrics?|hd|4k)?\s*(video|audio)(\s*clip)?\s*$|(ה?קליפ ה?רשמי)/gi, ' '));
  s = tidy(s.replace(/^["'“”״‘’「*]+(.*?)["'“”״‘’」*]+$/, '$1'));
  if (!flat(s)) s = tidy(t);
  return { n: s.length > 90 ? s.slice(0, 88) + '…' : s, who };
}
const secs = d => { const m = (d || '').match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/); return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : 0; };

// ---- YouTube ----
const stat = {};
const no = why => { stat[why] = (stat[why] || 0) + 1; return false; };
function fits(v) {
  const c = v.contentDetails, rr = c?.regionRestriction, d = secs(c?.duration);
  if (rr?.blocked?.includes('IL') || (rr?.allowed && !rr.allowed.includes('IL'))) return no('blocked in Israel');
  if (v.status?.embeddable === false || v.status?.privacyStatus !== 'public') return no('not embeddable');
  if (c.contentRating?.ytRating) return no('adults only');
  if (v.snippet.liveBroadcastContent !== 'none' || d < 95 || d > 9 * 60) return no('length');
  if (!+v.statistics?.viewCount) return no('not out yet');
  return true;
}
async function videos(ids, part = 'snippet,contentDetails,status,statistics') {
  const out = [];
  for (let i = 0; i < ids.length; i += 50) out.push(...((await api('videos', { part, id: ids.slice(i, i + 50).join(',') })).items || []));
  return out;
}
const artists = [];
for (const [s, t] of Object.entries(ARTISTS)) for (const x of t.split(' | ')) { const i = x.lastIndexOf(':'); artists.push({ s, a: x.slice(0, i), ch: x.slice(i + 1).split('+') }); }
const byArtist = new Map(); // section + artist -> songs
for (const o of old.songs) if (o.yt && !o.x) { const k = o.s + '|' + o.a; (byArtist.get(k) || byArtist.set(k, []).get(k)).push(o); }
let quota = false;
// Many singers keep their old videos on a second channel, "<name>VEVO", which only the Vevo company can open
const vevo = { ...old.vevo };
async function findVevo(A) {
  const h = A.a.normalize('NFKD').replace(/[^A-Za-z0-9]/g, '');
  if (vevo[A.a] !== undefined || IL.includes(A.s) || h.length < 2) return;
  const j = await api('channels', { part: 'snippet', forHandle: '@' + h + 'VEVO' });
  const c = (j.items || [])[0]; vevo[A.a] = c && flat(c.snippet.title) === flat(h) + 'vevo' ? c.id : '';
}
const plist = async (id, page) => api('playlistItems', { part: 'contentDetails,snippet', maxResults: 50, playlistId: id, ...(page && { pageToken: page }) });
async function artist(A) {
  await findVevo(A);
  const k = A.s + '|' + A.a, was = byArtist.get(k) || [], chs = [...new Set([...A.ch, vevo[A.a]].filter(Boolean))];
  const ids = new Set(was.map(o => o.yt)), names = new Set([A.a]);
  let seen = 0;
  const add = j => { for (const x of j.items || []) { seen++; names.add(tidy(x.snippet.channelTitle.replace(/VEVO$|\b(official|music|channel|tv)\b|הערוץ הרשמי|הרשמי|ערוץ/ig, ''))); if (!SKIP.test(x.snippet.title)) ids.add(x.contentDetails.videoId); } };
  for (const c of chs) {
    const id = c.slice(2);
    try {
      // YouTube keeps ready lists of a channel's most watched (UULP) and latest (UULF) full-length videos
      const pop = await plist('UULP' + id).catch(e => { if (e.quota) throw e; return null; });
      if (pop) { add(pop); add(await plist('UULF' + id).catch(e => { if (e.quota) throw e; return {}; })); }
      else { let page = '', n = 0; do { const j = await plist('UU' + id, page); add(j); page = was.length < 4 ? j.nextPageToken : ''; } while (page && ++n < 6); }
    } catch (e) { if (e.quota) quota = true; else if (!/playlistNotFound/.test(e.message)) warn.push(`${A.a} ${c}: ${e.message}`); }
  }
  if (quota) return;
  const N = [...new Set([...names].map(flat))].filter(Boolean); N.raw = [...names];
  const il = IL.includes(A.s), good = [];
  for (const v of await videos([...ids])) {
    // only this artist's own channels, and only what they filed as music
    const t = v.snippet.title;
    if (!chs.includes(v.snippet.channelId) || v.snippet.categoryId !== '10' || SKIP.test(t) || !song(A.s, t) || !fits(v)) continue;
    good.push({ yt: v.id, n: parse(t, N).n, a: A.a, s: A.s, l: secs(v.contentDetails.duration), v: +v.statistics?.viewCount || 0, d: Math.floor(Date.parse(v.snippet.publishedAt) / 1000), ok: il || (v.contentDetails.licensedContent && JUNK.test(t)) });
  }
  // the same song in several videos: the most watched stays
  good.sort((a, b) => b.v - a.v);
  const uniq = [], had = new Set();
  for (const g of good) { const f = flat(g.n.replace(/\(.*?\)|\b(ft|feat)\b.*$/gi, '')) || flat(g.n); if (had.has(f)) continue; had.add(f); uniq.push(g); }
  // far below the singer's hits there are mostly greetings and clips from the road
  const floor = (uniq[0]?.v || 0) / 250, top = uniq.filter(g => g.v >= floor).slice(0, TOP);
  const fresh = uniq.filter(g => !top.includes(g) && g.ok && NOW - g.d < 120 * DAY).sort((a, b) => b.d - a.d).slice(0, FRESH);
  byArtist.set(k, [...top, ...fresh].map(({ ok, ...g }) => g));
  if (top.length < 3) warn.push(`${A.a}: ${top.length} songs from ${seen} videos`);
}
// YouTube's own chart playlists: they all belong to one channel, and are found by name
const GLOBAL = 'PL4fGSI1pDJn6puJdseH2Rt9sMvt9E2M4i';
async function chartLists() {
  const ch = (await api('playlists', { part: 'snippet', id: GLOBAL })).items?.[0]?.snippet; if (!ch) throw new Error('chart channel not found');
  const all = []; let page = '', n = 0;
  do { const j = await api('playlists', { part: 'snippet', channelId: ch.channelId, maxResults: 50, ...(page && { pageToken: page }) }); all.push(...(j.items || []).map(x => ({ id: x.id, t: x.snippet.title }))); page = j.nextPageToken; } while (page && ++n < 10);
  console.log('charts by', ch.channelTitle, all.length, 'global list:', ch.title, '| Israel:', all.filter(x => /israel/i.test(x.t)));
  return all;
}
function chartSongs(vs) {
  const out = [];
  for (const v of vs) {
    if (!v.contentDetails.licensedContent) { no('chart: not a content partner'); continue; }
    if (/teaser|trailer|#shorts/i.test(v.snippet.title) || !fits(v)) continue;
    const a = tidy(v.snippet.channelTitle.replace(/VEVO$| - Topic$|\bofficial( channel)?\b|הערוץ הרשמי/ig, '')).replace(/([a-z])([A-Z])/g, '$1 $2'), N = [flat(a)]; N.raw = [a];
    const p = parse(v.snippet.title, N);
    out.push({ yt: v.id, n: p.n, a: p.who || a, l: secs(v.contentDetails.duration), v: +v.statistics?.viewCount || 0, d: Math.floor(Date.parse(v.snippet.publishedAt) / 1000) });
  }
  return out;
}
async function listSongs(id) {
  const ids = []; let page = '';
  do { const j = await plist(id, page); ids.push(...(j.items || []).map(x => x.contentDetails.videoId)); page = j.nextPageToken; } while (page && ids.length < 100);
  const by = new Map((await videos(ids)).map(v => [v.id, v])); return chartSongs(ids.map(i => by.get(i)).filter(Boolean));
}
const popular = async region => chartSongs((await api('videos', { part: 'snippet,contentDetails,status,statistics', chart: 'mostPopular', videoCategoryId: '10', regionCode: region, maxResults: 50 })).items || []);

// ---- Internet Archive ----
const len = l => !l ? 0 : /:/.test(l) ? l.split(':').reduce((a, b) => a * 60 + +b, 0) : Math.round(+l);
async function archive() {
  const free = [], done = new Set();
  for (const A of ALBUMS) {
    let ids = A.ids;
    if (!ids) {
      ids = [];
      for (const [sort, rows] of [['downloads desc', A.top], ['publicdate desc', A.fresh]]) {
        const r = await get('https://archive.org/advancedsearch.php?' + new URLSearchParams({ q: A.q, 'fl[]': 'identifier', 'sort[]': sort, rows, output: 'json' }));
        ids.push(...((await r.json()).response?.docs || []).map(x => x.identifier));
      }
    }
    ids = [...new Set(ids)].filter(x => !done.has(x)); ids.forEach(x => done.add(x));
    const got = new Map();
    await pool(ids, 5, async id => {
      const m = await (await get('https://archive.org/metadata/' + encodeURIComponent(id))).json().catch(() => null);
      if (!m?.files || m.is_dark || !/creativecommons\.org/.test(m.metadata.licenseurl || '')) return;
      const cr = [m.metadata.creator].flat()[0], f = m.files.filter(f => /\.mp3$/i.test(f.name) && !/_64kb|_vbr\.mp3$/i.test(f.name) && !f.private && len(f.length) >= 60 && len(f.length) < 20 * 60 && !/remix|cover|tribute|unchained melody|eleanor rigby/i.test(f.title || f.name));
      const seen = new Set(), L = [];
      for (const x of f) {
        let n = (x.title && !/[\u3400-\u9fff\ufe30-\ufe4f\uff00-\uffef\ufffd]/.test(x.title) ? x.title : x.name.replace(/.*\//, '').replace(/\.mp3$/i, '')).replace(/_/g, ' ');
        if (/ - \d\d /.test(n)) n = n.replace(/^.* - \d\d (- )?/, ''); // "singer - album - 03 name"
        n = tidy(n.replace(/^\d\d[\s.-]+(?=\S)/, '')); const key = flat(n);
        if (!key || seen.has(key)) continue; seen.add(key);
        const who = id === 'musopen-chopin' ? 'Chopin · Musopen' : x.artist || x.creator || cr || '';
        L.push({ u: `${id}/${x.name.split('/').map(encodeURIComponent).join('/')}`, n, a: tidy(String(who)), s: A.s, l: len(x.length), c: m.metadata.licenseurl.replace(/^https?:\/\/creativecommons\.org\//, '').replace(/\/$/, '') });
      }
      got.set(id, L.slice(0, A.per));
    });
    for (const id of ids) free.push(...(got.get(id) || []));
  }
  return free;
}

const free = await archive().catch(e => (warn.push('archive: ' + e.message), []));
const charts = {};
try {
  const all = await chartLists().catch(e => { if (e.quota) throw e; warn.push(e.message); return []; }), had = new Set(), fresh = L => L.filter(o => !had.has(o.yt) && had.add(o.yt));
  const pick = re => all.find(x => re.test(x.t))?.id, il = [pick(/songs.*israel/i), pick(/videos.*israel/i)].filter(Boolean);
  charts.il = []; for (const id of il) charts.il.push(...fresh(await listSongs(id)));
  charts.il.push(...fresh(await popular('IL')));
  had.clear(); charts.world = fresh(await listSongs(GLOBAL));
} catch (e) { if (e.quota) quota = true; warn.push('chart: ' + e.message); }
// in a different order every day, so that if the quota runs out it is not always the same singers who wait
await pool([...artists].sort(() => Math.random() - 0.5), 5, async A => { if (!quota) await artist(A).catch(e => { if (e.quota) quota = true; warn.push(A.a + ': ' + e.message); }); });

// ---- write ----
const songs = [], at = new Map();
for (const A of artists) for (const o of byArtist.get(A.s + '|' + A.a) || []) { if (!at.has(o.yt)) { at.set(o.yt, o); songs.push(o); } }
const lists = {};
for (const k of ['il', 'world']) {
  const L = charts[k]?.length >= 10 ? charts[k] : null;
  if (!L) { lists[k] = old.lists?.[k] || []; for (const o of old.songs) if (lists[k].includes(o.yt) && !at.has(o.yt)) { at.set(o.yt, o); songs.push(o); } continue; }
  lists[k] = L.map(o => o.yt); for (const o of L) if (!at.has(o.yt)) { o.x = 1; at.set(o.yt, o); songs.push(o); } // x: only from a chart
}
const F = free.length >= 200 ? free : old.songs.filter(o => o.u);
songs.push(...F);
warn.forEach(w => console.warn('!', w));
const count = {}; songs.forEach(o => count[o.s || 'chart'] = (count[o.s || 'chart'] || 0) + 1);
console.log({ songs: songs.length, count, il: lists.il.length, world: lists.world.length, dropped: stat, units, quota });
if (songs.length < 800 || F.length < 200) { console.error('thin data, keeping the old list'); process.exit(1); }
writeFileSync(output, `{"t":${NOW},"vevo":${JSON.stringify(vevo)},"lists":${JSON.stringify(lists)},"songs":[\n${songs.map(o => JSON.stringify(o)).join(',\n')}\n]}\n`);
if (quota) console.log('::warning::YouTube quota ran out; singers that were not reached keep their old songs');
