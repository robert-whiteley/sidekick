/** Japanese. English text → its translation; see ../index.ts. Kept in the order of the English text. */
const table: Record<string, string> = {
  'Here is the picture.': 'この写真です。',
  'No alarm is set.': 'アラームは設定されていません。',
  'The download has stalled. Sidekick keeps trying.':
    'ダウンロードが止まっています。Sidekickは引き続き試します。',
  'To set one, say the time.': '設定するには時刻を言ってください。',
  'I didn’t do that: nothing was set, sent or changed. Try saying it another way.':
    '実行していません。何も設定、送信、変更していません。別の言い方で試してください。',
  'Nothing was set, sent or changed.': '何も設定、送信、変更していません。',
  'About the answer before:': '前の回答について：',
  'Correction: your camera’s memory has pictures, and I didn’t look at them for this answer. Ask what the camera saw and I will.':
    '訂正：カメラの記憶には画像がありますが、この回答では確認していません。「カメラに何が映っていたか」と聞いていただければ確認します。',
  'Correction: I didn’t do that. Nothing was set, sent or changed.':
    '訂正：実行していません。何も設定、送信、変更していません。',
  '1. Here, send a backup straight to the new phone with Quick Share, AirDrop or a cable. Sidekick uploads nothing; the file only goes online if you pick an online app.':
    '1. ここで、Quick Share、AirDrop、またはケーブルでバックアップを新しいスマホに直接送ります。Sidekick は何もアップロードしません。オンラインのアプリを選んだ場合だけ、ファイルがオンラインを通ります。',
  '2. On the new phone, install Sidekick and finish its set-up.':
    '2. 新しいスマホに Sidekick をインストールし、初期設定を終えます。',
  '3. There, save the received file to Files, use “Restore from a file” below, and type your passphrase. It works between Android and iPhone.':
    '3. 新しいスマホで、受け取ったファイルを「ファイル」に保存し、下の「ファイルから復元」を使ってパスフレーズを入力します。Android と iPhone の間でも使えます。',
  '3. There, share the received file to Sidekick, or use “Restore from a file” below, and type your passphrase. It works between Android and iPhone.':
    '3. 新しいスマホで、受け取ったファイルを Sidekick に共有するか、下の「ファイルから復元」を使って、パスフレーズを入力します。Android と iPhone の間でも使えます。',
  'A backup is one encrypted file with your chat, memories, people and their voices, facts, notes, reminders, routines, settings, photos and audio. Messages waiting to send are in it too: after a restore each one is a draft, sent only if you tap Send. It needs no account.':
    'バックアップは、チャット、記憶、人とその声、事実、メモ、リマインダー、ルーティン、設定、写真、音声を入れた 1 つの暗号化ファイルです。送信待ちのメッセージも入ります。復元後はそれぞれ下書きになり、「送信」をタップしたときだけ送信されます。アカウントは不要です。',
  'The export is not encrypted. Voiceprints, passwords, keys and sign-ins are not in it.':
    '書き出したファイルは暗号化されません。声紋、パスワード、キー、ログイン情報は含まれません。',
  'Google Drive backup waits until you set a passphrase. Nothing is uploaded without one.':
    'Google ドライブのバックアップは、パスフレーズを設定するまで行われません。パスフレーズなしでは何もアップロードされません。',
  'Delete the older backups that are not encrypted?':
    '暗号化されていない古いバックアップを削除しますか？',
  'They are deleted from your Google Drive for good. The app can’t restore them; on a computer they can still be opened and read.':
    'Google ドライブから完全に削除されます。アプリでは復元できませんが、パソコンではまだ開いて読むことができます。',
  'Deleted from Google Drive.': 'Google ドライブから削除しました。',
  'Not all of them could be deleted. Try again, or delete them in Drive.':
    '一部を削除できませんでした。もう一度試すか、ドライブで削除してください。',
  'A backup needs a passphrase: only encrypted backups go to Google Drive. Until you set one, nothing is uploaded.':
    'バックアップにはパスフレーズが必要です。Google ドライブに保存されるのは暗号化されたバックアップだけです。設定するまで何もアップロードされません。',
  'Write the passphrase down. If you forget it, nobody can recover it and the backups can’t be opened.':
    'パスフレーズを書き留めておいてください。忘れると誰にも復元できず、バックアップを開けなくなります。',
  'Set a passphrase': 'パスフレーズを設定',
  'Backups from before are still in your Google Drive, not encrypted. They stay there unless you delete them.':
    '以前のバックアップが、暗号化されないまま Google ドライブに残っています。削除しない限りそのまま残ります。',
  'Delete the older backups': '古いバックアップを削除',
  'An encrypted backup of everything, to your Google Drive.':
    'すべての暗号化バックアップを Google ドライブに保存します。',
  'Save an encrypted backup to your Google Drive, under a passphrase you choose. Sidekick can only see the backup files it made.':
    '自分で決めたパスフレーズで暗号化したバックアップを Google ドライブに保存します。Sidekick が見られるのは、自分で作成したバックアップファイルだけです。',
  'Save an encrypted backup to your Google Drive, under a passphrase you choose.':
    '自分で決めたパスフレーズで暗号化したバックアップを Google ドライブに保存します。',
  'This was waiting to send when your backup was made. It has not been sent.':
    'このメッセージは、バックアップの作成時に送信待ちでした。まだ送信されていません。',
  'A passphrase is set. It is kept in this phone’s secure keystore so backups can be made without typing it; a restore always asks for it.':
    'パスフレーズは設定済みです。入力なしでバックアップできるよう、このスマホの安全なキーストアに保管されます。復元のときは必ず入力が必要です。',
  'AI model': 'AI モデル',
  About: '情報',
  'About Sidekick': 'Sidekick について',
  'About them': 'この人について',
  'About you': 'あなたについて',
  'Add a routine': 'ルーティンを追加',
  'Adding calendar events': 'カレンダーの予定の追加',
  Advanced: '詳細設定',
  'Alarms and timers: Set alarms and timers': 'アラームとタイマー: アラームとタイマーを設定',
  'Also save photos I take to the phone’s gallery': '撮った写真をスマホのギャラリーにも保存',
  'Always allow for this': 'これは常に許可',
  'Always allowed': '常に許可',
  'Read without a card each time. Remove one to be asked again.':
    '毎回カードなしで読み取ります。削除すると、再び確認されます。',
  'Ask again before reading {source}': '{source} を読む前に再度確認する',
  'Always keep free for the phone': 'スマホ用に常に空けておく容量',
  'Answer calls by voice': '声で電話に出る',
  'App lock': 'アプリのロック',
  'App lock asks again': 'ロックを再び求めるまで',
  'Apps Sidekick can use': 'Sidekick が使えるアプリ',
  'Ask Sidekick': 'Sidekick に聞く',
  'Ask about it': 'これについて聞く',
  'Ask about “{subject}”': '「{subject}」について聞く',
  'Asked of them': '相手に聞いたこと',
  Assistant: 'アシスタント',
  'At least {count} characters; several words are best. Write it down: without it a backup can’t be opened, and nobody can reset it.':
    '{count} 文字以上。複数の単語がおすすめです。書き留めてください。これがないとバックアップは開けず、誰も再設定できません。',
  'Attach a file': 'ファイルを添付',
  'Auto-pause': '自動一時停止',
  'Back up': 'バックアップする',
  'Back up to Google Drive now': '今すぐ Google ドライブにバックアップ',
  Backup: 'バックアップ',
  'Backup and restore': 'バックアップと復元',
  'Better models': 'より良いモデル',
  Calendar: 'カレンダー',
  'Calendar permission': 'カレンダーの権限',
  'Calendar: Add and change events': 'カレンダー: 予定の追加と変更',
  'Calendar: Read my calendar': 'カレンダー: カレンダーを読む',
  Camera: 'カメラ',
  'Camera & audio': 'カメラと音声',
  'Camera memory': 'カメラの記憶',
  Cancel: 'キャンセル',
  'Change passphrase': 'パスフレーズを変更',
  'Choose a folder for the backup…': 'バックアップの保存先フォルダを選んでください…',
  'Choose a model': 'モデルを選ぶ',
  'Choose the backup file…': 'バックアップファイルを選んでください…',
  'Choose which photos': '写真を選ぶ',
  'Close camera': 'カメラを閉じる',
  'Close the answer': '回答を閉じる',
  'Collecting your data…': 'データを集めています…',
  Connection: '接続',
  Connections: '連携',
  'Consent mode': '同意モード',
  Contacts: '連絡先',
  'Contacts permission': '連絡先の権限',
  'Contacts: Answer about birthdays': '連絡先: 誕生日について答える',
  'Contacts: Save, change and delete contacts (you confirm each one)':
    '連絡先: 連絡先の保存・変更・削除（1 件ずつ確認します）',
  'Contacts: Look up contacts': '連絡先: 連絡先を調べる',
  'Conversation notes': '会話メモ',
  'Delete everything': 'すべて削除',
  'Delete location history': '位置情報の履歴を削除',
  'Delete one source': 'ソースを 1 つ削除',
  'Delete the last hour': '直近 1 時間を削除',
  'Delete the picture model': '画像モデルを削除',
  'Delete today': '今日の分を削除',
  'Describe camera frames': 'カメラの映像を説明する',
  'Do Not Disturb access': '「通知をミュート」へのアクセス',
  Download: 'ダウンロード',
  'Download the picture model': '画像モデルをダウンロード',
  Downloaded: 'ダウンロード済み',
  'Downloading from Google Drive…': 'Google ドライブからダウンロード中…',
  Downloads: 'ダウンロード',
  'Draft text': '下書きのテキスト',
  'Draw pictures on this phone.': 'このスマホで絵を描きます。',
  'Driving and walking mode': '運転・歩行モード',
  'Email (Gmail): Send emails from Sidekick': 'メール (Gmail): Sidekick からメールを送信',
  'Encrypting… keep Sidekick open.': '暗号化中… Sidekick を開いたままにしてください。',
  'Exact reminder and routine times': 'リマインダーとルーティンの正確な時刻',
  'Export everything': 'すべて書き出す',
  Feedback: 'フィードバック',
  'Folders and files': 'フォルダとファイル',
  Forecast: '見通し',
  'Forget my voice': '私の声を忘れる',
  'Forget passphrase on this phone': 'このスマホのパスフレーズを忘れる',
  'Frames per question': '質問ごとのフレーム数',
  'Frames per second': '1 秒あたりのフレーム数',
  'Get quick fixes': '簡単な修正を受け取る',
  'Google Drive backup': 'Google ドライブのバックアップ',
  'Google Drive backup: Back up to Google Drive':
    'Google ドライブのバックアップ: Google ドライブにバックアップ',
  'Google Tasks: Sync with Google Tasks': 'Google Tasks: Google Tasks と同期',
  'Got it': 'わかりました',
  'Hands-free': 'ハンズフリー',
  'Health: Read health data when asked': 'ヘルスケア: 頼まれたら健康データを読む',
  'Home-screen widget': 'ホーム画面のウィジェット',
  'How Sidekick talks, listens and answers.': 'Sidekick の話し方、聞き方、答え方。',
  'Image detail': '画像の細かさ',
  'Inputs and outputs': '入力と出力',
  'Instructions only': '指示のみ',
  'Interpreter languages': '通訳の言語',
  Keep: '保存',
  'Keep camera stills for': 'カメラの静止画の保存期間',
  'Keep conversation audio for': '会話音声の保存期間',
  'Low-power camera': '省電力カメラ',
  'Keep filming when the phone is locked': 'スマホのロック中も撮影を続ける',
  'Keep memories for': '記憶の保存期間',
  'Keep periods': '保存期間',
  'Keep video for': '動画の保存期間',
  Language: '言語',
  Languages: '言語',
  'Offline knowledge': 'オフラインの知識',
  'Wikipedia, travel guides, a dictionary and places on this phone, for answers without internet.':
    'このスマートフォン内のWikipedia、旅行ガイド、辞書、場所の情報。インターネットなしで答えます。',
  'Language packs': '言語パック',
  'Language packs when travelling': '旅行中の言語パック',
  'Languages Sidekick can speak and hear without internet.':
    'インターネットなしで Sidekick が話し、聞き取れる言語。',
  'Languages your iPhone can speak and hear without internet.':
    'インターネットなしで iPhone が話し、聞き取れる言語。',
  'When you travel': '旅行するとき',
  'Large downloads on mobile data': 'モバイルデータでの大きなダウンロード',
  Licences: 'ライセンス',
  'Live camera on. Tap to stop.': 'ライブカメラがオンです。タップで停止。',
  'Live conversation notes': 'ライブ会話メモ',
  Location: '位置情報',
  'Looking in Google Drive…': 'Google ドライブを検索中…',
  'Lowest battery for reading': '読み取りを行う最低バッテリー残量',
  'Make pictures': '画像を作る',
  'Maps and directions: Open directions': '地図と経路: 経路を開く',
  'Measure the AI chip again': 'AI チップを測り直す',
  Memory: '記憶',
  'Messages: Read new messages when asked': 'メッセージ: 頼まれたら新着メッセージを読む',
  'Messages: Read texts and send them directly (when Sidekick is your assistant)':
    'メッセージ: SMS を読んで直接送信（Sidekick がアシスタントのとき）',
  'Messages: Reply from Sidekick (through the notification)':
    'メッセージ: Sidekick から返信（通知経由）',
  'Messages: Write new messages (opens the app ready to send)':
    'メッセージ: 新しいメッセージを書く（送信できる状態でアプリを開く）',
  Microphone: 'マイク',
  Model: 'モデル',
  'Modify system settings': 'システム設定の変更',
  'Move to a new phone': '新しいスマホに移行',
  'Music and media: Control playback': '音楽とメディア: 再生を操作',
  "Music and media: Say what's playing": '音楽とメディア: 再生中の曲を伝える',
  'Mute this answer': 'この回答の読み上げを消音',
  Name: '名前',
  'News feeds': 'ニュースフィード',
  'Next version': '次のバージョン',
  'No encrypted backups in Google Drive yet. Backups made before a passphrase was set can’t be restored in the app.':
    'Google ドライブに暗号化バックアップはまだありません。パスフレーズ設定前のバックアップはアプリ内で復元できません。',
  'Not in it: the AI models (they download again), video, sign-ins, the location history and the places you named (a memory still says where it was made), and the folders you picked for Phone search (pick them again after a restore).':
    '含まれないもの: AI モデル（再ダウンロードされます）、動画、ログイン情報、位置情報の履歴と名前を付けた場所（記憶には作成した場所が残ります）、スマホ内検索用に選んだフォルダ（復元後に選び直してください）。',
  'Not now': '今はしない',
  'Not on iPhone yet.': 'iPhone ではまだ使えません。',
  Note: 'メモ',
  Notes: 'メモ',
  'Notes and recaps': 'メモと振り返り',
  'Notification access': '通知へのアクセス',
  Notifications: '通知',
  'Notifications: Read notifications when asked': '通知: 頼まれたら通知を読む',
  'Off the record': 'オフレコ',
  'On this phone': 'このスマホ内',
  'Online lookup': 'オンライン検索',
  'Open chat': 'チャットを開く',
  'Opening and checking the backup…': 'バックアップを開いて確認中…',
  'Other apps: Rides': 'その他のアプリ: 配車',
  'Other apps: Search and Waze': 'その他のアプリ: 検索と Waze',
  Passphrase: 'パスフレーズ',
  'Passphrase again': 'パスフレーズ（もう一度）',
  'Passphrase of this backup': 'このバックアップのパスフレーズ',
  'Passphrase set. Write it down somewhere safe.':
    'パスフレーズを設定しました。安全な場所に書き留めてください。',
  'Pause reading': '読み取りを一時停止',
  People: '人',
  'Permission to change contacts': '連絡先を変更する権限',
  Person: '人',
  'Phone assistant': 'スマホのアシスタント',
  'Phone calls: Call straight away (no dialler step)': '通話: すぐに発信（ダイヤル画面なし）',
  'Phone calls: Who called and missed calls (when Sidekick is your assistant)':
    '通話: 着信の相手と不在着信（Sidekick がアシスタントのとき）',
  'Phone camera': 'スマホのカメラ',
  'Phone controls: Do Not Disturb': 'スマホの操作: 通知をミュート',
  'Phone controls: Open Wi-Fi, Bluetooth, data and airplane switches':
    'スマホの操作: Wi-Fi、Bluetooth、データ通信、機内モードのスイッチを開く',
  'Phone controls: Open apps by name': 'スマホの操作: 名前でアプリを開く',
  'Phone controls: Play songs, albums and podcasts by name':
    'スマホの操作: 名前で曲、アルバム、ポッドキャストを再生',
  'Phone controls: Screen brightness, rotation and timeout':
    'スマホの操作: 画面の明るさ、回転、消灯までの時間',
  'Phone controls: Torch': 'スマホの操作: ライト',
  'Phone controls: Volume and ringer': 'スマホの操作: 音量とマナーモード',
  'Phone features': 'スマホの機能',
  'Phone info: Battery, storage and phone status':
    'スマホの情報: バッテリー、ストレージ、スマホの状態',
  'Phone info: Find my phone (rings for 30 s)': 'スマホの情報: スマホを探す（30 秒鳴ります）',
  'Phone info: Read and copy the clipboard': 'スマホの情報: クリップボードの読み取りとコピー',
  'Phone info: Screen time per app': 'スマホの情報: アプリごとの利用時間',
  'Phone info: Steps (from the phone’s step counter)': 'スマホの情報: 歩数（スマホの歩数計から）',
  'Phone search': 'スマホ内検索',
  Photo: '写真',
  'Photo folders': '写真フォルダ',
  Photos: '写真',
  'Photos you ask about.': '質問する写真。',
  'Photos, folders and files Sidekick may search.':
    'Sidekick が検索してよい写真、フォルダ、ファイル。',
  'Pick a part': '一部を選ぶ',
  'Picked files': '選んだファイル',
  'Picked folders': '選んだフォルダ',
  'Places where listening pauses': '聞き取りを一時停止する場所',
  'Previous version': '前のバージョン',
  Privacy: 'プライバシー',
  'Privacy policy': 'プライバシーポリシー',
  'Quick Settings tile': 'クイック設定タイル',
  'Quick ways to ask': 'すばやく聞く方法',
  'Quiet hours': 'おやすみ時間',
  'Quiet hours end': 'おやすみ時間の終了',
  'Quiet hours start': 'おやすみ時間の開始',
  'Read aloud': '読み上げる',
  'Read back before sending': '送信前に読み上げる',
  'Read new messages aloud': '新着メッセージを読み上げる',
  'Read photos on battery': 'バッテリー使用中も写真を読み取る',
  Reading: '読み取り',
  'Recent conversations': '最近の会話',
  Recommended: 'おすすめ',
  'Remember conversations': '会話を覚える',
  'Remember photos': '写真を覚える',
  'Remember where I was': 'いた場所を覚える',
  Reminders: 'リマインダー',
  'Reminders permission': 'リマインダーの権限',
  'Remove screenshot': 'スクリーンショットを削除',
  'Remove the photo index': '写真のインデックスを削除',
  'Replace in the app': 'アプリ内で置き換える',
  'Replace what is on this phone?': 'このスマホの内容を置き換えますか？',
  Reset: 'リセット',
  Restore: '復元',
  'Restore from Google Drive': 'Google ドライブから復元',
  'Restore from a file': 'ファイルから復元',
  'Restore this backup': 'このバックアップを復元',
  'Restored {rows} items and {files} files. Restarting Sidekick…':
    '{rows} 件の項目と {files} 個のファイルを復元しました。Sidekick を再起動します…',
  'Restored {rows} items and 1 file. Restarting Sidekick…':
    '{rows} 件の項目と 1 個のファイルを復元しました。Sidekick を再起動します…',
  'Restored. Close Sidekick and open it again to see your data.':
    '復元しました。Sidekick を閉じて開き直すとデータが表示されます。',
  'Restoring replaces the chat, memories, people, notes, reminders and settings Sidekick holds on this phone with the backup. This can’t be undone.':
    '復元すると、このスマホの Sidekick にあるチャット、記憶、人、メモ、リマインダー、設定がバックアップの内容に置き換わります。元に戻せません。',
  'Restoring replaces what Sidekick holds on this phone with the backup, then restarts Sidekick. Backups from an older version of the app can be restored.':
    '復元すると、このスマホの Sidekick の内容がバックアップに置き換わり、Sidekick が再起動します。古いバージョンのアプリのバックアップも復元できます。',
  'Restoring…': '復元中…',
  Retry: '再試行',
  Routines: 'ルーティン',
  Save: '保存',
  'Save a backup file': 'バックアップファイルを保存',
  'Save sheet': 'シートを保存',
  Saved: '保存済み',
  'Screenshot. Drag a box over the part to ask about.':
    'スクリーンショット。質問したい部分を枠で囲んでください。',
  'Scroll to the latest message': '最新のメッセージへ移動',
  'Search folders I choose': '選んだフォルダを検索',
  'Search my photos': '写真を検索',
  Send: '送信',
  'Send a backup to another phone': '別のスマホにバックアップを送る',
  Sending: '送信',
  'Set a passphrase first.': '先にパスフレーズを設定してください。',
  'Set passphrase': 'パスフレーズを設定',
  Settings: '設定',
  Share: '共有',
  'Show conversation': '会話を表示',
  Sidekick: 'Sidekick',
  'Smart home': 'スマートホーム',
  'Smart home connection': 'スマートホームの接続',
  Mail: 'メール',
  'Mail connection': 'メール接続',
  Sound: 'サウンド',
  'Speak answers': '回答を読み上げる',
  'Speech speed': '話す速さ',
  Speed: '速さ',
  'Speed test': '速度テスト',
  Stop: '停止',
  'Stop asking about this': 'これについて聞くのをやめる',
  'Stop dictating': '音声入力を停止',
  'Stop listening by itself when I pause': '話が途切れたら自動で聞き取りを止める',
  'Spoken answers off. Tap to turn on.': '音声での回答はオフです。タップしてオンにします。',
  'Spoken answers on. Tap to mute.': '音声での回答はオンです。タップするとミュートします。',
  'Stop speaking and mute answers': '読み上げを止めて回答をミュート',
  'Show the whole answer': '回答をすべて表示',
  'Stop reading aloud': '読み上げを停止',
  Storage: 'ストレージ',
  'Suggest follow-ups': 'フォローアップを提案',
  'Suggest private facts': '個人的な事実を提案',
  'Take photo': '写真を撮る',
  'Technical options most people never need.': 'ほとんどの人には必要のない技術的な設定。',
  Terms: '利用規約',
  'That passphrase doesn’t open this backup. Check it and try again.':
    'そのパスフレーズではこのバックアップを開けません。確認してもう一度お試しください。',
  'The backup file is damaged or incomplete. Nothing was changed.':
    'バックアップファイルが壊れているか、不完全です。何も変更されていません。',
  'The passphrase was removed from this phone. Earlier backups still need it.':
    'パスフレーズをこのスマホから削除しました。以前のバックアップには引き続き必要です。',
  'The phone couldn’t read or write the file. Nothing was changed.':
    'スマホがファイルを読み書きできませんでした。何も変更されていません。',
  'The phone’s apps Sidekick can use for you.': 'Sidekick があなたの代わりに使えるスマホのアプリ。',
  'The two don’t match yet.': '2 つがまだ一致していません。',
  'There is not enough free storage on the phone for this.': 'スマホの空き容量が足りません。',
  'Things Sidekick does by itself.': 'Sidekick が自動で行うこと。',
  'This backup was made by a newer Sidekick. Update the app, then restore.':
    'このバックアップは新しいバージョンの Sidekick で作られました。アプリを更新してから復元してください。',
  'This file is not a Sidekick backup.': 'このファイルは Sidekick のバックアップではありません。',
  'This version of the app can’t do backups yet. Update Sidekick from the store.':
    'このバージョンのアプリはまだバックアップに対応していません。ストアで Sidekick を更新してください。',
  Timeline: 'タイムライン',
  'Try again': 'もう一度試す',
  'Understand other languages around me': '周りの他の言語を理解する',
  'Usage access': '使用状況へのアクセス',
  'Use this part': 'この部分を使う',
  'Version, what’s new, privacy policy and feedback.':
    'バージョン、新機能、プライバシーポリシー、フィードバック。',
  'Vibrate on send and listen': '送信時と聞き取り時に振動',
  Voice: '音声',
  'Voice for answers': '回答の声',
  'Voice typing keyboard': '音声入力キーボード',
  'Wake word': 'ウェイクワード',
  'What Sidekick did': 'Sidekick がしたこと',
  'What Sidekick remembers about you.': 'Sidekick があなたについて覚えていること。',
  'What is kept, what goes online, and deleting.': '保存されるもの、オンラインに出るもの、削除。',
  'What the camera and microphone remember.': 'カメラとマイクが覚えるもの。',
  'What this phone can and can’t do.': 'このスマホでできること、できないこと。',
  'What uses space and how long things are kept.': '容量を使っているものと、保存期間。',
  'What was said': '話された内容',
  "What's new": '新機能',
  'Where notes go': 'メモの保存先',
  'Where reminders go': 'リマインダーの保存先',
  'You choose the folder. Keep the file somewhere other than this phone.':
    'フォルダは自分で選びます。ファイルはこのスマホ以外の場所にも保管してください。',
  'Your automations: Run my automations by name': 'オートメーション: 名前でオートメーションを実行',
  'Your data': 'あなたのデータ',
  'Your data sources': 'データソース',
  'Your own search server': '独自の検索サーバー',
  'Ask before using other apps': '他のアプリを使う前に確認する',
  'Keep small pictures for': '小さい画像を保存する期間',
  'Location permission': '位置情報の許可',
  'Notifications permission': '通知の許可',
  'Permission to start calls': '通話を開始する許可',
  'Photos permission': '写真の許可',
  'Apps Sidekick may read': 'Sidekickが読み取れるアプリ',
  'Stop filming': '撮影を停止',
  'Delete a stretch of time': '期間を削除',
  '{n} s': '{n}秒',
  '{n} min': '{n}分',
  'About {time}': '約{time}',
  'Finding it on your phone': 'スマホ内を検索中',
  Writing: '作成中',
  'Looking it up': '調べ中',
  'Working it out': '計算中',
  'Setting it up': '設定中',
  'Working on it': '処理中',
  'Waiting for its turn': '順番待ち',
  'Needs you': '操作が必要です',
  'Done in {time}': '{time}で完了',
  'Stopped when the app closed': 'アプリが閉じて停止しました',
  'Could not finish': '完了できませんでした',
  Stopped: '停止しました',
  'A step did not work': 'うまくいかなかった手順があります',
  'Switching to your chat…': 'チャットに切り替えています…',
  'Finishing a task step, then answering…': 'タスクの手順を終えてから答えます…',
  'Run again': 'もう一度実行',
  Done: '完了',
  Failed: '失敗',
  Running: '実行中',
  Tasks: 'タスク',
  'Nothing running. Ask for something with several steps and it runs here.':
    '実行中のものはありません。複数の手順が必要なことを頼むと、ここで実行されます。',
  'Notify me about tasks': 'タスクを通知する',
  'Tasks, {n} open': 'タスク、{n}件進行中',
  'Draft ready': '下書きができました',
  'Could be downloaded': 'ダウンロードできます',
  'Voice chat': '音声チャット',
  'Stop voice chat': '音声チャットを停止',
  'Voice chat: listening': '音声チャット：聞いています',
  Mute: 'ミュート',
  Unmute: 'ミュート解除',
  'Voice chat: muted': '音声チャット：ミュート中',
  'Voice chat: speaking': '音声チャット：話しています',
  'Voice chat: thinking': '音声チャット：考えています',
  'Talk back and forth: I listen, answer out loud and listen again':
    '交互に話す：聞いて、声で答えて、また聞きます',
  'Opens the camera full screen to take one photo': 'カメラを全画面で開いて写真を1枚撮ります',
  Context: 'コンテキスト',
  'Context: hearing on, seeing off': 'コンテキスト：聞く オン、見る オフ',
  'Context: hearing off, seeing on': 'コンテキスト：聞く オフ、見る オン',
  'Context: hearing on, seeing on': 'コンテキスト：聞く オン、見る オン',
  'Context: hearing off, seeing off': 'コンテキスト：聞く オフ、見る オフ',
  'Context: seeing on': 'コンテキスト：見る オン',
  'Context: seeing off': 'コンテキスト：見る オフ',
  'Context is how Sidekick understands what is going on around you.':
    'コンテキストは、Sidekickが身の回りの状況を理解するための仕組みです。',
  Hearing: '聞く',
  'Listens for your wake word and remembers what is said around you.':
    'ウェイクワードを待ち受け、周りで話されたことを覚えます。',
  Seeing: '見る',
  'Looks through the camera and remembers what it sees.': 'カメラ越しに見て、見たものを覚えます。',
  'All of it stays on this phone. Nothing is uploaded.':
    'すべてこのスマートフォンの中に保存され、何もアップロードされません。',
  'Seeing is on: I keep looking through the camera and remember what I see, until you switch it off in Context. The camera at the bottom takes just one photo.':
    '「見る」がオンです。コンテキストでオフにするまで、カメラ越しに見続けて、見たものを覚えます。下のカメラは写真を1枚撮るだけです。',
  More: 'その他',
  'Live captions': 'ライブ字幕',
  'What Sidekick remembers: you, people, notes, timeline.':
    'Sidekickが覚えていること：あなた、人物、メモ、タイムライン。',
  'Subtitles of speech or phone sound on screen, right now. Not saved like Context.':
    '話し声や端末の音を、今この場で画面に字幕表示します。コンテキストのようには保存されません。',
  'Nothing in this chat is saved while it is on':
    'オンの間は、このチャットの内容は何も保存されません',
  'A recording is still being saved': '録音をまだ保存しています',
  'Ask off the record': '記録なしで質問',
  Close: '閉じる',
  'Go offline': 'オフラインにする',
  'Handing this to a task, about {time}.': 'これをタスクに任せます。約{time}かかります。',
  Leave: '退出',
  'Leave off the record?': '記録なしモードを終了しますか?',
  'Leave voice chat?': '音声チャットを終了しますか?',
  'Off the record · {time}': '記録なし · {time}',
  'Off the record. Nothing here is saved.': '記録なし。ここでは何も保存されません。',
  'Off the record: not saved, and gone when you leave':
    '記録なし:何も保存されず、退出すると消えます',
  'Online tasks are still running. Go offline and stop them?':
    'オンラインのタスクがまだ実行中です。オフラインにして停止しますか?',
  'Opens the photos full screen': '写真を全画面で開きます',
  'Opens the task': 'タスクを開きます',
  'Photo {n} of {total}': '写真 {n}/{total}',
  'Something is still running here. Leaving ends this chat and nothing from it is kept.':
    'ここではまだ処理が続いています。退出するとこのチャットは終わり、内容は何も残りません。',
  Task: 'タスク',
  'Task: {name}': 'タスク:{name}',
  'The answer being given will stop.': '現在の回答は停止します。',
  'Turn off': 'オフにする',
  'Turning Context off now can cut it short. Turn it off anyway?':
    '今コンテキストをオフにすると録音が途切れることがあります。それでもオフにしますか?',
  '{n} photos': '写真{n}枚',
  'Delete this moment': 'このシーンを削除',
  'Not this one': 'これではない',
  Brightness: '明るさ',
  'Choose from the gallery': 'ギャラリーから選ぶ',
  'Flash off': 'フラッシュ オフ',
  'Flash on': 'フラッシュ オン',
  'Flash when it is dark': '暗いときはフラッシュ',
  'Grid lines': 'グリッド線',
  Light: 'ライト',
  'Photo mode': '写真モード',
  'Recording {time}': '録画中 {time}',
  Retake: '撮り直す',
  'Self-timer off': 'セルフタイマー オフ',
  'Self-timer {n} seconds': 'セルフタイマー {n} 秒',
  'Start filming': '撮影を開始',
  'Telephoto camera': '望遠カメラ',
  'The photo waits for you to use it or retake it. Hold to save it to memory with a voice note instead.':
    '写真は、使うか撮り直すまでここで待ちます。長押しすると、音声メモ付きで記憶に保存します。',
  'The photo you took': '撮った写真',
  'Use photo': '写真を使う',
  'Use the back camera': '背面カメラを使う',
  'Use the front camera': '前面カメラを使う',
  Video: 'ビデオ',
  'Video mode': 'ビデオモード',
  'Wide camera': '広角カメラ',
  'Zoom {zoom}': 'ズーム {zoom}',
  'Drag a box over the part you want to ask about.': '質問したい部分をドラッグして囲んでください。',
  'Let Sidekick read the text on your screen?': 'Sidekickに画面のテキストを読み取らせますか？',
  'Sidekick uses Android’s Accessibility service to read the text shown on your screen, including text from other apps, such as messages, web pages and emails, when you ask it a question like “what’s on my screen?” or “summarise this”. It does this only when you ask. It does not tap, type or change anything in other apps, and it does not take screenshots with this service.':
    'Sidekickは、Androidのユーザー補助サービスを使って、画面に表示されているテキストを読み取ります。メッセージ、ウェブページ、メールなど他のアプリのテキストも含まれ、「画面に何がある？」や「これを要約して」のように質問したときだけ行います。他のアプリで操作したり、入力したり、何かを変更したりすることはなく、このサービスで画面のスクリーンショットも撮りません。',
  'The text is read and answered on your phone by Sidekick’s on-device model. It is not sent to us or to anyone else, and Sidekick has no servers. It is kept only until you close the answer (up to 2 hours for “recent screens”; you can clear it any time). Some apps hide their text from every app that is not a screen reader; Sidekick will not see that. You can exclude apps in Settings, and switch this off any time in Android’s Accessibility settings.':
    'テキストは、お使いのスマートフォン上でSidekickの端末内モデルが読み取って回答します。私たちや他の誰かに送信されることはなく、Sidekickにはサーバーがありません。回答を閉じるまでだけ保持されます（「最近の画面」は最大2時間。いつでも消去できます）。スクリーンリーダー以外のすべてのアプリからテキストを隠すアプリもあり、Sidekickにはそれは見えません。設定でアプリを除外でき、Androidのユーザー補助設定でいつでもオフにできます。',
  'This is not an accessibility tool. Android will warn that the service can “see what’s on your screen”. That is correct: it can see it, and this is the only way Sidekick uses that access.':
    'これはユーザー補助ツールではありません。Androidは、このサービスが「画面に表示されている内容を確認できる」と警告します。その通りで、確認できますが、Sidekickがそのアクセスを使うのはここで説明した方法だけです。',
  'Agree and continue': '同意して続ける',
  'Let Sidekick remember what you see on screen?': 'Sidekickに画面で見たものを記憶させますか？',
  'Sidekick can also remember the text you see in apps, so you can search it later (“what did Sam say about the book?”). While this is on, it reads the text of each screen you look at, not only when you ask. It keeps it on this phone, encrypted, for 7 days (you choose), skips password fields and the apps you exclude, and deletes it when you tell it to.':
    'Sidekickは、アプリで見たテキストを記憶して、後で検索できるようにすることもできます（「サムは本について何て言ってた？」）。オンの間は、質問したときだけでなく、見ている各画面のテキストを読み取ります。テキストは暗号化してこのスマートフォンに7日間（変更可能）保存し、パスワード欄と除外したアプリはスキップし、あなたが指示すれば削除します。',
  'It is not included in backups or in Export everything unless you turn that on. Nothing is sent anywhere. This is off until you agree below.':
    'オンにしない限り、バックアップや「すべてをエクスポート」には含まれません。どこにも送信されません。下で同意するまでオフです。',
  'Turn it on in Android': 'Androidでオンにする',
  'Android opens its Accessibility settings. Find Sidekick (under Downloaded apps or Installed apps), turn it on and confirm. Android will warn you; that is the warning explained on the last screen.':
    'Androidのユーザー補助設定が開きます。Sidekick（「ダウンロードしたアプリ」または「インストール済みのアプリ」の中）を見つけて、オンにして確認してください。Androidが警告を表示します。これは前の画面で説明した警告です。',
  'Open Android settings': 'Androidの設定を開く',
  'Reading {n} of {m}': '読み上げ {n}/{m}',
  'Back a bit': '少し戻る',
  'Resume reading aloud': '読み上げを再開',
  'Pause reading aloud': '読み上げを一時停止',
  'Skip ahead': '先へ進む',
  'Remember this': '覚えておく',
  Erase: '消去',
  'There is no photo to erase from. Ask Sidekick about a photo, then tap “Brush over it”.':
    '消去する写真がありません。写真についてSidekickに聞いてから「Brush over it」をタップしてください。',
  '1 day': '1日',
  '1 download takes about {size} on this phone. {free} is free.':
    'ダウンロード1件でこのスマホの約{size}を使っています。空きは{free}です。',
  '1 memory': '記憶1件',
  '1 screen kept.': '保存された画面は1件です。',
  'A note needs some words.': 'メモには文字が必要です。',
  'A one-time download of {size}; you can leave the app while it runs.':
    '一度だけ{size}をダウンロードします。ダウンロード中はアプリを閉じても大丈夫です。',
  'About 1 minute left': '残り約1分',
  'About {h} h {m} min left': '残り約{h}時間{m}分',
  'About {n} minutes left': '残り約{n}分',
  'Action items are offered as follow-ups in Memory › To-dos; nothing is used until you approve it.':
    'アクション項目は「記憶」›「やること」にフォローアップとして提案されます。承認するまで何も使われません。',
  Add: '追加',
  'Add Documents': '「書類」を追加',
  'Add Quick Settings tile': 'クイック設定のタイルを追加',
  'Add a time for this reminder first.': '先にこのリマインダーの時刻を追加してください。',
  'Add an app (package name)': 'アプリを追加(パッケージ名)',
  'Add another folder': '別のフォルダを追加',
  'Add another photo folder': '別の写真フォルダを追加',
  'Add camera photos': 'カメラの写真を追加',
  'Add feed': 'フィードを追加',
  'Add files': 'ファイルを追加',
  'Add files from Downloads': 'ダウンロードからファイルを追加',
  'Add home-screen widget': 'ホーム画面にウィジェットを追加',
  'Add one in Settings › Accessibility › Spoken Content › Voices.':
    '「設定」›「アクセシビリティ」›「読み上げコンテンツ」›「声」で追加してください。',
  'Add screenshots': 'スクリーンショットを追加',
  'Address of your Home Assistant box': 'Home Assistant 機器のアドレス',
  'Adds this routine': 'このルーティンを追加します',
  'Agree and download ({size} GB)': '同意してダウンロード({size} GB)',
  'Agreed to notes: what they say is remembered.': 'メモに同意済み:話した内容は記憶されます。',
  Allow: '許可',
  'Allow exact reminder times': 'リマインダーの正確な時刻を許可',
  'Allow location': '位置情報を許可',
  'Allow only some photos': '一部の写真のみ許可',
  'Allow the rest': '残りを許可',
  'Allow ticked': 'チェックしたものを許可',
  'Allow {name}': '{name}を許可',
  'Allow “Sidekick memory” in the phone’s settings': 'スマホの設定で「Sidekick の記憶」を許可',
  Allowed: '許可済み',
  'An assistant that sees and hears what you do, remembers it, and answers questions about it.':
    'あなたの行動を見聞きして覚え、それについての質問に答えるアシスタントです。',
  'An assistant you ask by voice or text. Show it a photo or tell it something, and it remembers and answers questions about it.':
    '声やテキストで頼めるアシスタントです。写真を見せたり話したりすると、覚えていて質問に答えます。',
  'Anything to remember about {name}': '{name}について覚えておくこと',
  'Apple Home is blocked for Sidekick: allow it under Settings → Privacy & Security → HomeKit.':
    'Sidekick は Apple Home をブロックされています。「設定」→「プライバシーとセキュリティ」→「HomeKit」で許可してください。',
  'Apple Home: the first time you ask, iPhone asks whether Sidekick may use your home. Commands go from this iPhone to your accessories through Apple Home and nowhere else.':
    'Apple Home:初めて頼むとき、iPhone が Sidekick にホームの使用を許可するか確認します。コマンドはこの iPhone から Apple Home 経由でアクセサリに送られ、他へは送られません。',
  Approve: '承認',
  'Apps that are never read': '読み取らないアプリ',
  'Ask Sidekick to draw something and it makes the picture on this phone.':
    'Sidekick に絵を頼むと、このスマホ上で画像を作ります。',
  'Ask about this': 'これについて質問',
  'Ask about, summarise or translate what is on your screen, from the tile, widget or voice':
    '画面に表示されている内容について質問・要約・翻訳できます(タイル、ウィジェット、音声から)',
  'Ask “what’s on my screen?”, “summarise this” or “translate this”, pull out dates, addresses and tracking numbers, have a reply drafted, or hear a page read aloud, from the Read my screen tile, the widget or by voice, without making Sidekick your phone’s assistant. It only reads: it never taps, types or changes anything in other apps, takes no screenshots, and nothing leaves your phone.':
    '「画面に何が表示されている?」「これを要約して」「これを翻訳して」と頼んだり、日付・住所・追跡番号を抜き出したり、返信の下書きを作ったり、ページを読み上げたりできます。「画面を読む」タイル、ウィジェット、音声から使えて、Sidekick をスマホのアシスタントにする必要はありません。読み取るだけで、他のアプリをタップ・入力・変更することはなく、スクリーンショットも撮らず、何もスマホの外に出ません。',
  'Audio no longer kept': '音声は保存されていません',
  Available: '利用可能',
  'Back 5 seconds': '5秒戻る',
  'Back to moment': 'その場面に戻る',
  'Back up now': '今すぐバックアップ',
  'Backed up to Google Drive.': 'Google ドライブにバックアップしました。',
  'Backing up…': 'バックアップ中…',
  'Backup failed; see the chat.': 'バックアップに失敗しました。チャットをご覧ください。',
  'Being tracked': '追跡中',
  'Brush over what to remove, a little wider than it, then tap Erase.':
    '消したい部分を、少し広めになぞってから「消去」をタップしてください。',
  'By downloading you agree to the terms below.':
    'ダウンロードすると、以下の条件に同意したことになります。',
  'Calendar permission was not given.': 'カレンダーの許可が与えられませんでした。',
  'Captions could not start.': '字幕を開始できませんでした。',
  'Checking…': '確認中…',
  'Choose a folder for the export…': '書き出し先のフォルダを選んでください…',
  'Choose a screenshot': 'スクリーンショットを選ぶ',
  'Choose in the screen that opened, then come back.':
    '開いた画面で選んでから、戻ってきてください。',
  'Close captions': '字幕を閉じる',
  'Close this tip': 'このヒントを閉じる',
  'Connected. Smart home is on.': '接続しました。スマートホームがオンです。',
  'Contacts permission was not given.': '連絡先の許可が与えられませんでした。',
  'Contrast: high': 'コントラスト:高',
  'Contrast: normal': 'コントラスト:標準',
  'Couldn’t keep that.': '保存できませんでした。',
  'Couldn’t open settings.': '設定を開けませんでした。',
  'Couldn’t open the calendar.': 'カレンダーを開けませんでした。',
  'Couldn’t open the photo.': '写真を開けませんでした。',
  'Couldn’t open the picker.': '選択画面を開けませんでした。',
  'Couldn’t read that time': 'その時刻を読み取れませんでした',
  Delete: '削除',
  'Delete all': 'すべて削除',
  'Delete all screen memories': '画面の記憶をすべて削除',
  'Delete all screen memories?': '画面の記憶をすべて削除しますか?',
  'Delete memory': '記憶を削除',
  'Delete this note': 'このメモを削除',
  'Delete this place?': 'この場所を削除しますか?',
  'Delete this row': 'この行を削除',
  'Delete {name}': '{name}を削除',
  'Delete {name} and everything they said': '{name}と話した内容をすべて削除',
  'Delete {name}?': '{name}を削除しますか?',
  Dismiss: '却下',
  'Done speaking': '話し終えた',
  'Done: if it isn’t right, undo or brush a bit wider.':
    '完了しました。うまくいかない場合は、元に戻すか、もう少し広くなぞってください。',
  'Download now': '今すぐダウンロード',
  'Download progress': 'ダウンロードの進行状況',
  'Download {size} now on mobile data, or wait for Wi-Fi?':
    'モバイルデータで今すぐ{size}をダウンロードしますか?それともWi-Fiを待ちますか?',
  'Downloading the picture model': '画像モデルをダウンロード中',
  'Downloading {name}': '{name}をダウンロード中',
  'Due {when}': '期限 {when}',
  'Each chip is timed on your next question.': '各チップの速度は、次の質問のときに計測されます。',
  Edit: '編集',
  Email: 'メール',
  'English ⇄ {name}': '英語 ⇄ {name}',
  'Erase more': 'さらに消去',
  'Every weekday at 8am brief me': '平日の毎朝8時に要点を教えて',
  'Everything Sidekick did for you, newest first. Nothing is kept here while you are off the record.':
    'Sidekick があなたのために行ったことを新しい順に表示します。オフレコ中はここに何も保存されません。',
  'Everything works with no internet, even in airplane mode. Only web search goes online, and only if you turn it on.':
    'インターネットがなくても、機内モードでもすべて使えます。オンラインになるのはウェブ検索だけで、オンにした場合に限ります。',
  'Export everything first': '先にすべて書き出す',
  '1 file could not be read and is not in it.': '1個のファイルは読み取れず、含まれていません。',
  '{n} files could not be read and are not in it.':
    '{n}個のファイルは読み取れず、含まれていません。',
  'Export stopped. Nothing was saved.': '書き出しを中止しました。何も保存されていません。',
  'There is not enough free storage for the export, so nothing was saved. Free some space or pick another folder, then try again.':
    '書き出しに必要な空き容量が足りないため、何も保存されませんでした。空き容量を増やすか別のフォルダを選んで、もう一度お試しください。',
  'The export could not be written, so nothing was saved. Try again, or pick another folder.':
    '書き出しを保存できなかったため、何も保存されませんでした。もう一度試すか、別のフォルダを選んでください。',
  'Stopping the export…': '書き出しを中止しています…',
  'Exporting: {done} of {total} files.': '書き出し中：{total}個中{done}個のファイル。',
  'Keep Sidekick open until it is done: in the background the phone may pause or end the export.':
    '終わるまでSidekickを開いたままにしてください。バックグラウンドでは、スマートフォンが書き出しを一時停止または終了することがあります。',
  'Stop the export': '書き出しを中止',
  'The last export was cut off because Sidekick was closed. Export again. If its folder has a file that ends in “.part”, delete that file.':
    'Sidekickが閉じられたため、前回の書き出しは途中で終わりました。もう一度書き出してください。フォルダに「.part」で終わるファイルがあれば削除してください。',
  'Stopped. Nothing was changed.': '中止しました。何も変更されていません。',
  'Saving the backup in the folder…': 'バックアップをフォルダに保存しています…',
  'Exported {n} files to “{folder}”.': '{n}個のファイルを「{folder}」に書き出しました。',
  'Exported 1 file to “{folder}”.': '1個のファイルを「{folder}」に書き出しました。',
  'Filling it in…': '補完中…',
  'Find Sidekick under Downloaded apps or Installed apps and switch it on. If the switch is greyed out because Sidekick was installed from a file, open Sidekick’s App info, tap the three dots and choose Allow restricted settings, then try again.':
    '「ダウンロードしたアプリ」または「インストール済みのアプリ」から Sidekick を見つけてオンにしてください。ファイルからインストールしたためスイッチがグレーの場合は、Sidekick のアプリ情報を開き、3つのドットをタップして「制限付き設定を許可」を選び、もう一度試してください。',
  'Follow-ups': 'フォローアップ',
  'Forward 5 seconds': '5秒進む',
  'Full screen': '全画面',
  'Get voice': '音声を入手',
  'Getting Sidekick ready': 'Sidekick を準備しています',
  'Getting {name} speech ({mb} MB)': '{name}の音声を取得中({mb} MB)',
  'Has not agreed to notes. With consent mode on, what they say is not kept.':
    'メモに同意していません。同意モードがオンのとき、話した内容は保存されません。',
  Hide: '隠す',
  'High contrast, off': 'ハイコントラスト、オフ',
  'High contrast, on': 'ハイコントラスト、オン',
  'How Sidekick works': 'Sidekick のしくみ',
  'If one of these is a person, rename them and they go back in the list.':
    'この中に人物がいる場合は、名前を付け直すとリストに戻ります。',
  'Include in backups and Export everything': 'バックアップと「すべて書き出し」に含める',
  'Is this {name}?': '{name}さんですか?',
  'It is switched on.': 'オンになっています。',
  "It's a small AI that runs on your phone, so it isn't an expert on deep specifics and can get things wrong. Check anything important.":
    'スマホ上で動く小さな AI なので、専門的な細部には強くなく、間違えることもあります。大切なことは確認してください。',
  'Its limits': 'できないこと',
  'Just freed {size} of old media.': '古いメディア{size}を解放しました。',
  'Keep less so it fits': '収まるように保存期間を短くする',
  'Keep screen memories for': '画面の記憶の保存期間',
  'Keep these captions as a note': 'この字幕をメモとして残す',
  'Kept in Notes': 'メモに保存しました',
  'Kept in Sidekick since {when}; edit it, delete it or send it to a notes app.':
    '{when}から Sidekick に保存されています。編集、削除、またはメモアプリへの送信ができます。',
  'Keyboard settings': 'キーボード設定',
  Kind: '種類',
  'Language packs use {size} on this phone. {free} free.':
    '言語パックはこのスマホの{size}を使っています。空きは{free}です。',
  'Larger text': '文字を大きく',
  'Last backup: {when}.': '最後のバックアップ:{when}',
  'Last heard {when}.': '最後に聞いたのは{when}です。',
  'Less than a minute left': '残り1分未満',
  'Listening back…': '聞き返し中…',
  'Listening…': '聞いています…',
  'Load more': 'さらに読み込む',
  'Location isn’t allowed for Sidekick yet.': 'Sidekick には位置情報がまだ許可されていません。',
  'Location unknown. Allow location for Sidekick, start listening, then try again.':
    '現在地が不明です。Sidekick に位置情報を許可し、リスニングを開始してから、もう一度試してください。',
  'Long-lived access token': '長期アクセストークン',
  'Long-press the home screen, tap Widgets and pick Sidekick.':
    'ホーム画面を長押しして「ウィジェット」をタップし、Sidekick を選んでください。',
  'Make Sidekick the phone’s assistant': 'Sidekick をスマホのアシスタントにする',
  'Make the token in Home Assistant: your profile, Security, Long-lived access tokens. The address and token are kept in this phone’s secure keystore and are not in exports or backups.':
    'Home Assistant でトークンを作成します:プロフィール → セキュリティ → 長期アクセストークン。アドレスとトークンはこのスマホの安全なキーストアに保存され、書き出しやバックアップには含まれません。',
  'Memories ({n})': '記憶({n})',
  'Messages and notifications': 'メッセージと通知',
  'Music and video': '音楽とビデオ',
  'Name, e.g. Work': '名前(例:職場)',
  'Named automatically (they said their name).': '自動で名前を付けました(本人が名前を言いました)。',
  'Needs a full https:// address.': 'https:// から始まる完全なアドレスが必要です。',
  'Needs a full https:// address; not used.':
    'https:// から始まる完全なアドレスが必要です。使用されていません。',
  'Needs: {needs}': '必要なもの:{needs}',
  'Never read, and never remembered. Starts with password managers, banks and payment, and health apps; remove any you want, add more by package name.':
    '読み取りも記憶もされません。最初はパスワード管理、銀行・決済、ヘルスケアのアプリが入っています。不要なものは削除でき、パッケージ名で追加もできます。',
  'New name for {name}': '{name}の新しい名前',
  'New note': '新しいメモ',
  'New routine': '新しいルーティン',
  'News feed address': 'ニュースフィードのアドレス',
  No: 'いいえ',
  'No account, no cloud. Nothing you say, show or type is sent to anyone.':
    'アカウントもクラウドもありません。話したこと、見せたもの、入力したことは誰にも送信されません。',
  'No apps yet.': 'まだアプリはありません。',
  'No facts saved yet.': '保存された事実はまだありません。',
  'No follow-ups yet.': 'フォローアップはまだありません。',
  'No notes with those words.': 'その言葉を含むメモはありません。',
  'No notes yet.': 'メモはまだありません。',
  'No saved photos yet. Photos you ask about are kept here.':
    '保存された写真はまだありません。質問した写真はここに保存されます。',
  'No time': '時刻なし',
  'No voices yet. They appear as Sidekick hears people.':
    '音声はまだありません。Sidekick が人の声を聞くと表示されます。',
  'None yet.': 'まだありません。',
  'Not allowed. The phone will not ask again: open its settings to allow it.':
    '許可されていません。スマホは再度確認しないため、設定を開いて許可してください。',
  'Not allowed. You can allow it later in Settings → Connections, or when you ask for it.':
    '許可されていません。後で「設定」→「連携」から、または必要になったときに許可できます。',
  'Not available in this version of Sidekick.': 'この版の Sidekick では利用できません。',
  'Not available on this phone': 'このスマホでは利用できません',
  'Not backed up yet.': 'まだバックアップされていません。',
  'Not found.': '見つかりません。',
  'Not tracked yet': 'まだ追跡していません',
  'Notes you write here or ask Sidekick to keep.':
    'ここに書いたメモ、または Sidekick に保存を頼んだメモです。',
  'Nothing kept yet. Share something to Sidekick from any app, or use a button above.':
    'まだ何も保存されていません。どのアプリからでも Sidekick に共有するか、上のボタンを使ってください。',
  'Nothing kept.': '保存されたものはありません。',
  'Nothing remembered yet.': 'まだ何も記憶していません。',
  'Nothing remembered yet. What Sidekick sees, hears or is told to remember shows up here, by day.':
    'まだ何も記憶していません。Sidekick が見たり聞いたり、覚えるよう頼まれたりしたことが、日ごとにここに表示されます。',
  'Nothing to allow: it opens your email app.': '許可は不要です。メールアプリが開きます。',
  'Nothing to allow: it opens your music app.': '許可は不要です。音楽アプリが開きます。',
  'Nothing to allow: the phone starts the call after you confirm.':
    '許可は不要です。確認後にスマホが通話を開始します。',
  'Nothing yet. Ask Sidekick to add an event or set an alarm and it shows here.':
    'まだありません。Sidekick に予定の追加やアラームの設定を頼むと、ここに表示されます。',
  'Nothing yet. When you say e.g. “{name}, can you send the report by Friday?” it shows here.':
    'まだありません。たとえば「{name}さん、金曜までにレポートを送ってくれる?」と言うと、ここに表示されます。',
  'Notifications are off for Sidekick, so results show only in the chat.':
    'Sidekick の通知がオフのため、結果はチャットにのみ表示されます。',
  'Notifications are off for Sidekick, so this reminder will not alert you.':
    'Sidekick の通知がオフのため、このリマインダーでは通知されません。',
  OK: 'OK',
  'Off by default, with its own agreement. When on, Sidekick keeps the text of what you look at, encrypted on this phone, so you can ask “what was that article I read about …?” or “what was that number?”. Passwords, codes and card numbers are never kept.':
    '初期設定ではオフで、専用の同意が必要です。オンにすると、見ているもののテキストが暗号化されてこのスマホに保存され、「…について読んだあの記事は何だった?」「あの番号は何だった?」と聞けます。パスワード、コード、カード番号は保存されません。',
  'Off the record: shown here only, and can’t be kept.':
    'オフレコ:ここにだけ表示され、保存はできません。',
  'Off. Nothing is read.': 'オフです。何も読み取りません。',
  'Off: screen memories stay on this phone only. On: they go into Drive backups and exports like everything else.':
    'オフ:画面の記憶はこのスマホにのみ残ります。オン:他のデータと同じように、ドライブのバックアップや書き出しに含まれます。',
  'Off: turn on “Back up to Google Drive” in Connections.':
    'オフ:「連携」で「Google ドライブにバックアップ」をオンにしてください。',
  'Offline knowledge uses {size} on this phone. {free} free.':
    'オフライン知識はこのスマホの{size}を使っています。空きは{free}です。',
  'Offline packs are not on the iPhone yet.': 'オフラインパックは iPhone ではまだ使えません。',
  'On iPhone the speakers can’t be told apart, and captions stop when you leave this screen.':
    'iPhone では話者を区別できず、この画面を離れると字幕は止まります。',
  'On iPhone: {list}': 'iPhone では:{list}',
  'On. Sidekick reads the text on your screen only when you ask.':
    'オンです。Sidekick は、頼まれたときだけ画面のテキストを読み取ります。',
  'Only kept facts are used in answers.': '保存された事実だけが回答に使われます。',
  Open: '開く',
  'Open Android’s Accessibility settings': 'Android のユーザー補助設定を開く',
  'Open full screen': '全画面で開く',
  'Open in {app}': '{app}で開く',
  'Open notes': 'メモを開く',
  'Open phone settings': 'スマホの設定を開く',
  'Open settings': '設定を開く',
  'Open storage settings': 'ストレージ設定を開く',
  'Opens a draft in your email app, with only the app version and phone model added.':
    'メールアプリで下書きを開きます。追加されるのはアプリのバージョンとスマホの機種だけです。',
  'Opens it in its app': '対応するアプリで開きます',
  'Opens the choices': '選択肢を開きます',
  'Optional files that let Sidekick look things up without the internet, and quickly with it. Nothing is downloaded until you tap Download. They are used only on this phone.':
    'インターネットなしでも、あればより速く、Sidekick が調べものをできるようにする任意のファイルです。「ダウンロード」をタップするまで何もダウンロードされません。このスマホ内だけで使われます。',
  'Otherwise Android may deliver reminders late.':
    '許可しないと、Android がリマインダーを遅れて届けることがあります。',
  'Paste the token': 'トークンを貼り付け',
  'Paste what I copied': 'コピーしたものを貼り付け',
  Pause: '一時停止',
  'Pause 1 hour': '1時間停止',
  'Pause 15 minutes': '15分停止',
  'Pause listening here': 'ここではリスニングを停止',
  'Paused. Nothing is read until you resume.': '一時停止中です。再開するまで何も読み取りません。',
  'Phone assistant settings': 'スマホのアシスタント設定',
  'Phone calls': '通話',
  'Photo no longer kept': '写真は保存されていません',
  'Photo. Drag over what to remove.': '写真。消したい部分をなぞってください。',
  'Pick a picture or a screenshot.': '画像またはスクリーンショットを選んでください。',
  Play: '再生',
  'Play the recording': '録音を再生',
  'Press and hold any setting to ask about it.':
    '設定を長押しすると、その設定について質問できます。',
  'Pull down Quick Settings, tap the pencil and drag “Ask Sidekick” in.':
    'クイック設定を引き下ろし、鉛筆アイコンをタップして「Sidekick に質問」をドラッグしてください。',
  'Read the screen text': '画面のテキストを読み取る',
  'Read them again now': '今すぐ再読み込み',
  'Reading calendar': 'カレンダーを読み取り中',
  'Reading contacts': '連絡先を読み取り中',
  'Reading the clipboard is off. Turn it on in Settings, Connections.':
    'クリップボードの読み取りがオフです。「設定」の「連携」でオンにしてください。',
  'Recommended for this phone: {model}': 'このスマホにおすすめ:{model}',
  Reject: '拒否',
  'Remember what I see on screen': '画面で見たものを記憶する',
  "Remembering what you saw and heard, reminders, drafting messages and emails, and telling you about what's in front of you.":
    '見聞きしたことの記憶、リマインダー、メッセージやメールの下書き、目の前にあるものの説明が得意です。',
  "Remembering what you told it and showed it, reminders, calendar events, and telling you about what's in your photos.":
    '話したことや見せたものの記憶、リマインダー、カレンダーの予定、写真に写っているものの説明が得意です。',
  Remove: '削除',
  'Remove file {name}': 'ファイル「{name}」を削除',
  'Remove folder {name}': 'フォルダ「{name}」を削除',
  'Remove from this phone': 'このスマホから削除',
  'Remove photo folder {name}': '写真フォルダ「{name}」を削除',
  Rename: '名前を変更',
  'Rename {name}': '{name}の名前を変更',
  Resume: '再開',
  Routine: 'ルーティン',
  'Runs on your phone, with no account and no tracking.':
    'スマホ上で動作し、アカウントも追跡もありません。',
  'Save and check': '保存して確認',
  'Save notes': 'メモを保存',
  'Save wake word': 'ウェイクワードを保存',
  'Saved (type to replace)': '保存済み(入力すると置き換わります)',
  'Saved.': '保存しました。',
  'Say it': '話す',
  'Say “remember that…” to save a fact.': '「…を覚えておいて」と言うと、事実を保存できます。',
  'Say “this is home” where you are to name a place.':
    'その場所で「ここは自宅」と言うと、場所に名前を付けられます。',
  'Says it again': 'もう一度読み上げます',
  'Screen memory': '画面の記憶',
  'SearXNG server address': 'SearXNG サーバーのアドレス',
  'Search notes': 'メモを検索',
  'Send feedback': 'フィードバックを送る',
  Show: '表示',
  'Show more': 'さらに表示',
  'Showing what the microphone hears. Switch to what the phone plays':
    'マイクが拾っている音を表示中。スマホで再生中の音に切り替える',
  'Showing what the phone plays. Switch to the microphone':
    'スマホで再生中の音を表示中。マイクに切り替える',
  'Sidekick doesn’t know your voice yet; it learns it from your next spoken questions.':
    'Sidekick はまだあなたの声を知りません。次に声で質問すると覚えます。',
  'Sidekick hit a problem on this screen. Nothing you saved is lost.':
    'この画面で Sidekick に問題が発生しました。保存したものは失われていません。',
  'Sidekick is locked': 'Sidekick はロックされています',
  'Sidekick is ready: choose above, then it opens.':
    'Sidekick の準備ができました。上で選ぶと開きます。',
  'Sidekick is your phone’s assistant.': 'Sidekick はこのスマホのアシスタントです。',
  'Sidekick needs {size} more free space on this phone.':
    'Sidekick には、このスマホにあと{size}の空き容量が必要です。',
  'Sidekick uses {used} · {free} free on the phone':
    'Sidekick の使用量 {used} ・ スマホの空き {free}',
  'Smaller text': '文字を小さく',
  Someone: '誰か',
  'Something to keep': '保存したい内容',
  'Something went wrong': '問題が発生しました',
  'Source: microphone': '入力元:マイク',
  'Source: phone audio': '入力元:スマホの音声',
  'Speak English': '英語で話す',
  'Speak {name}': '{name}で話す',
  Start: '開始',
  'Start again from the suggested list': 'おすすめのリストからやり直す',
  'Start subtitles': '字幕を開始',
  'Start with when: "Every day at 6pm …", "Whenever Sam messages me, …" or "When a notification about my parcel arrives, …".':
    'いつ行うかから始めてください:「毎日18時に…」「サムからメッセージが来たら…」「荷物の通知が届いたら…」など。',
  'Starting…': '開始しています…',
  'Stop excluding {app}': '{app}の除外を解除',
  'Stop subtitles': '字幕を停止',
  'Stop the recording': '録音を停止',
  'Storage used by kind': '種類別のストレージ使用量',
  'Subtitles are off.': '字幕はオフです。',
  'Subtitles could not start. Tap Start to try again.':
    '字幕を開始できませんでした。「開始」をタップしてもう一度試してください。',
  'Suggested (approve, edit or dismiss)': '提案(承認・編集・却下)',
  'Suggested from what you said (only used once you approve)':
    'あなたの発言からの提案(承認するまで使われません)',
  'Suggested {kind}': '提案:{kind}',
  'Switch lights, heating and other devices by asking, through Apple Home on this iPhone, or through your own Home Assistant box on your Wi-Fi (the box is used when you enter one).':
    '照明や暖房などの機器を、頼むだけで操作できます。この iPhone の Apple Home、またはお使いの Wi-Fi 上の Home Assistant 機器経由です(機器を入力すると、そちらが使われます)。',
  'Switch lights, heating and other devices by asking, through your own Home Assistant box on your Wi-Fi.':
    '照明や暖房などの機器を、頼むだけで操作できます。お使いの Wi-Fi 上の Home Assistant 機器経由です。',
  'Switch on “Sidekick voice typing” in the list that opens.':
    '開いたリストで「Sidekick 音声入力」をオンにしてください。',
  'Take back in phone settings': 'スマホの設定で取り消す',
  'Tap one to add it.': 'タップして追加します。',
  'That is not an address. Use the one you open Home Assistant with in your browser.':
    'アドレスではありません。ブラウザで Home Assistant を開くときのアドレスを入力してください。',
  'The address and token were removed from this phone.':
    'アドレスとトークンをこのスマホから削除しました。',
  'The lines were deleted.': '行は削除されました。',
  'The passphrase could not be kept on this phone.':
    'パスフレーズをこのスマホに保存できませんでした。',
  'The picture model is on this phone ({size} GB).':
    '画像モデルはこのスマホにあります({size} GB)。',
  'The wake word can\'t be empty. Keeping "{word}".':
    'ウェイクワードは空にできません。「{word}」のままにします。',
  'The {name} voice isn’t downloaded, so it can’t be spoken offline. Translations are still shown.':
    '{name}の音声はダウンロードされていないため、オフラインでは読み上げできません。翻訳は引き続き表示されます。',
  'There is nothing copied.': 'コピーされたものはありません。',
  'They do not fit.': '収まりません。',
  'Things they say about themselves (“I live in Leeds”) are suggested here.':
    '本人が自分について話したこと(「リーズに住んでいます」など)がここに提案されます。',
  'Things you share, copy, pick as a screenshot or say are kept on this phone. Ask about them in the chat. Dates in them can become reminders you approve here.':
    '共有・コピー・スクリーンショットとして選択・発言した内容は、このスマホに保存されます。チャットで質問できます。含まれる日付は、ここで承認するとリマインダーになります。',
  'This can’t be undone.': 'この操作は元に戻せません。',
  'This iPhone can’t hear {name} offline. You can still speak; your words are shown and spoken in {name}.':
    'この iPhone はオフラインでは{name}を聞き取れません。話すことはでき、あなたの言葉は{name}で表示・読み上げされます。',
  'This note was deleted.': 'このメモは削除されました。',
  'This person was deleted.': 'この人物は削除されました。',
  'This phone': 'このスマホ',
  'This phone has no {name} voice, so translations are shown but not spoken.':
    'このスマホには{name}の音声がないため、翻訳は表示のみで読み上げられません。',
  'Tick what you want. The phone asks about each one only when you tap Allow. Anything else asks the first time you need it. Every time Sidekick uses another app, a card asks first; you can change that in Settings.':
    '使いたいものにチェックを入れてください。「許可」をタップしたときだけ、スマホがそれぞれについて確認します。それ以外は、必要になった最初のときに確認されます。Sidekick が他のアプリを使うたびに、先にカードで確認します(設定で変更できます)。',
  Title: 'タイトル',
  'To hear {name}, Sidekick needs a {mb} MB download once (then it works offline). You can still speak; they can reply after it is in.':
    '{name}を聞き取るには、一度だけ{mb} MBのダウンロードが必要です(その後はオフラインで使えます)。話すことはでき、ダウンロードが終わると相手も返答できます。',
  'To-dos and reminders': 'やることとリマインダー',
  'Together your choices use about {total} in the long run (anything kept for ever counted for a year); {room} is free for them.':
    '選んだ設定を合計すると、長期的に約{total}を使います(永久保存は1年分として計算)。使える空きは{room}です。',
  'Translating text needs nothing: Sidekick does it itself. Interpreting a conversation needs a speech model for the other person’s language. Languages that share a model are one download, and the phone’s own voice for a language is installed separately.':
    'テキストの翻訳には何も必要ありません。Sidekick が自分で行います。会話の通訳には、相手の言語の音声モデルが必要です。モデルを共有する言語は1回のダウンロードで済み、スマホ自体の音声は別にインストールします。',
  'Translating…': '翻訳中…',
  'Turn an app off and Sidekick never reads, keeps or summarises its notifications, and cannot reply to or clear them. Notifications an app marks as private on the lock screen, and authenticator and password apps, are left alone. Apps appear here after they first post a notification.':
    'アプリをオフにすると、Sidekick はそのアプリの通知を読み取ったり、保存したり、要約したりせず、返信や消去もしません。ロック画面で非公開に設定された通知、認証アプリ、パスワードアプリの通知も対象外です。アプリは、最初に通知を出した後にここに表示されます。',
  'Turn on': 'オンにする',
  'Turn on voice typing keyboard': '音声入力キーボードをオンにする',
  'Type {word} to confirm': '確認のため「{word}」と入力',
  Undo: '元に戻す',
  Unlock: 'ロック解除',
  'Up to {n} feeds.': '最大{n}件のフィードまで。',
  'Use all Recommended values': 'すべておすすめの値を使う',
  'Use contact {name}': '連絡先「{name}」を使う',
  'Use {name}': '{name}を使う',
  'Version {v}': 'バージョン {v}',
  'Video position': '動画の再生位置',
  'Wait for Wi-Fi': 'Wi-Fiを待つ',
  'Waiting for Wi-Fi…': 'Wi-Fiを待っています…',
  'Waiting for an internet connection…': 'インターネット接続を待っています…',
  'Waiting for sound…': '音を待っています…',
  'Waiting for you to turn it on in Android’s Accessibility settings.':
    'Android のユーザー補助設定でオンにするのを待っています。',
  'Wake word set to "{word}".': 'ウェイクワードを「{word}」に設定しました。',
  What: '内容',
  'What Sidekick does': 'Sidekick でできること',
  'What is sent: your command, or a request for your device list, with the access token, to the address below and nowhere else. Nothing goes to any cloud. Unlocking a door, disarming an alarm or opening a garage always asks you to confirm first.':
    '送信されるのは、あなたのコマンドまたはデバイス一覧の要求と、アクセストークンだけで、送信先は下のアドレスのみです。クラウドには何も送られません。ドアの解錠、アラームの解除、ガレージの開放は、必ず先に確認を求めます。',
  "What it's good at": '得意なこと',
  'What should Sidekick be able to use?': 'Sidekick に何を使わせますか?',
  'What the camera saw': 'カメラが見たもの',
  'When, e.g. “next Tuesday at 3” (optional)': 'いつ(例:「来週火曜の3時」)(任意)',
  'While it is on, Android shows a notice that the service can see what is on your screen, and Sidekick shows a notification with a Pause button. Some apps hide their text from every app that is not a screen reader; Sidekick cannot read those.':
    'オンの間、Android はこのサービスが画面の内容を見られることを知らせる通知を表示し、Sidekick も一時停止ボタン付きの通知を表示します。一部のアプリは、スクリーンリーダー以外のアプリにはテキストを見せません。Sidekick はそれらを読み取れません。',
  'Wikipedia text is CC BY-SA 4.0; news headlines from GDELT (gdeltproject.org) link to the publisher.':
    'ウィキペディアのテキストは CC BY-SA 4.0 です。GDELT(gdeltproject.org)のニュース見出しは発行元にリンクします。',
  'Working out time left…': '残り時間を計算中…',
  'Works offline': 'オフラインで使えます',
  'Write a note': 'メモを書く',
  'Write something to keep': '保存したいことを書く',
  Yes: 'はい',
  You: 'あなた',
  'You are off the record, so nothing can be kept right now.':
    'オフレコ中のため、今は何も保存できません。',
  'Your data stays on your phone': 'データはスマホの中にとどまります',
  'Your iPhone has its own on-device speech and voices. Translating text needs nothing to download. Add a language’s dictation under Settings → General → Keyboard → Dictation and its voice under Accessibility → Spoken Content.':
    'iPhone には、デバイス上の音声認識と音声が備わっています。テキストの翻訳にはダウンロードは不要です。言語の音声入力は「設定」→「一般」→「キーボード」→「音声入力」、音声は「アクセシビリティ」→「読み上げコンテンツ」で追加してください。',
  'Your phone blocks this (Advanced Protection or a restriction), so it cannot be turned on.':
    'スマホによってブロックされている(高度な保護または制限)ため、オンにできません。',
  'Your places': 'よく行く場所',
  'Your routines ({n} of {max})': 'ルーティン({n}/{max})',
  'agreed to notes': 'メモに同意済み',
  'build {n}': 'ビルド {n}',
  'call someone after you confirm on a card': 'カードで確認したあと、誰かに電話をかける',
  'failed.': 'に失敗しました。',
  'failed:': 'に失敗しました:',
  fast: '高速',
  'find a number or email when you say a name': '名前を言うと、電話番号やメールアドレスを探す',
  'find and show photos when you ask': '頼まれたときに写真を探して表示する',
  'last ran {when}': '最終実行 {when}',
  medium: '中速',
  'not available': '利用不可',
  paused: '一時停止中',
  photo: '写真',
  'play songs and videos in your music apps': '音楽アプリで曲や動画を再生する',
  'read what you missed and answer messages after you confirm; show reminders':
    '見逃した内容を読み上げ、確認後にメッセージに返信し、リマインダーを表示する',
  'say where you are and what is near': '現在地と近くにあるものを答える',
  selected: '選択中',
  slower: '低速',
  'tell you what is coming up and add events after you confirm':
    '予定を教え、確認後にイベントを追加する',
  to: '〜',
  'write an email in your email app, ready for you to send':
    'メールアプリでメールを作成し、送信できる状態にする',
  '{name} is forgotten. This can’t be undone.': '{name}は忘れられます。この操作は元に戻せません。',
  '{notes} notes, {files} passages read, {events} events, {notifications} notifications kept.':
    'メモ{notes}件、読み取った文章{files}件、予定{events}件、保存した通知{notifications}件。',
  '{n} days': '{n}日',
  '{n} downloads take about {size} on this phone. {free} is free.':
    'ダウンロード{n}件でこのスマホの約{size}を使っています。空きは{free}です。',
  '{n} kept screens will be deleted from this phone. This can’t be undone.':
    '保存された画面{n}件がこのスマホから削除されます。この操作は元に戻せません。',
  '1 kept screen will be deleted from this phone. This can’t be undone.':
    '保存された画面1件がこのスマホから削除されます。この操作は元に戻せません。',
  '{n} lines': '{n}行',
  '1 line': '1行',
  '{n} memories': '記憶{n}件',
  '{n} passages read.': '読み取った文章:{n}件',
  '1 passage read.': '読み取った文章:1件',
  '{n} positions kept.': '保存された位置情報:{n}件',
  '1 position kept.': '保存された位置情報:1件',
  '{n} screens kept.': '保存された画面は{n}件です。',
  '{phone} · {speed} for AI': '{phone} ・ AI 処理は{speed}',
  '"{word}" can\'t be used as a wake word (unsupported letters). Keeping "{kept}".':
    '「{word}」はウェイクワードに使えません(対応していない文字)。「{kept}」のままにします。',
  'App password': 'アプリパスワード',
  'Ask Sidekick to read your newest mail, find a message, or write a draft, using your own mailbox.':
    '自分のメールボックスを使って、最新のメールを読む、メッセージを探す、下書きを書くをSidekickに頼めます。',
  'Connected. Mail is on: ask about your mail in the chat.':
    '接続しました。メールがオンです。チャットでメールについて聞いてみてください。',
  'Incoming mail server (IMAP)': '受信メールサーバー(IMAP)',
  'Mail works on Android only for now: this phone cannot connect a mailbox.':
    'メールは今のところAndroidでのみ使えます。このスマホではメールボックスに接続できません。',
  'Outgoing mail server (SMTP), if different': '送信メールサーバー(SMTP)(異なる場合)',
  'Paste the app password': 'アプリパスワードを貼り付け',
  'Sidekick connects to the servers you type below and to nothing else, always encrypted, and only while you ask. Your mail is read on this phone and is not kept; the password stays in the secure keystore, not in exports or backups. Nothing is sent or saved to your mailbox until you tap Send or Save to Drafts on the card showing the mail.':
    'Sidekickは、下に入力したサーバーにのみ、常に暗号化して、聞いたときだけ接続します。メールはこのスマホで読むだけで保存されません。パスワードは安全なキーストアに残り、エクスポートやバックアップには含まれません。メールを表示するカードで「送信」または「下書きに保存」をタップするまで、メールボックスには何も送信・保存されません。',
  'The mail settings and password were removed from this phone.':
    'メール設定とパスワードをこのスマホから削除しました。',
  'Use an app password made in your mail account’s security page, not your main password. Port 993 (SSL/TLS) is used for incoming mail unless you add another, such as imap.example.org:993; outgoing uses 465, or add :587 for STARTTLS.':
    'メインのパスワードではなく、メールアカウントのセキュリティページで作成したアプリパスワードを使ってください。受信にはポート993(SSL/TLS)を使います。imap.example.org:993のように別のポートを付けることもできます。送信は465を使い、STARTTLSなら:587を付けます。',
  'User name': 'ユーザー名',
  'your email address': 'メールアドレス',
  '(auto)': '(自動)',
  '1 file': '1 件のファイル',
  '1 hour': '1 時間',
  '1 message is waiting its turn.': '1 件のメッセージが順番待ちです。',
  '1 message, up to the latest.': '1 件のメッセージ(最新まで)。',
  '1 minute': '1 分',
  '1 minute ago': '1 分前',
  '1 photo': '1 枚の写真',
  'A document, spreadsheet, picture, recording, video or any file to ask about':
    '質問したい書類、表計算、画像、録音、動画など、どんなファイルでも',
  'A message can carry up to {n} photos and files.':
    '1 通のメッセージに添付できる写真とファイルは最大 {n} 個です。',
  'About “{subject}”': '「{subject}」について',
  'Adding in {n} s': '{n} 秒後に追加',
  'Saving in {n} s': '{n} 秒後に保存',
  'Allow the camera to capture.': '撮影するにはカメラを許可してください。',
  'Answer ready': '回答の準備ができました',
  'Answer: {text}': '回答:{text}',
  'Answered in {n} s': '{n} 秒で回答',
  'As a PDF': 'PDF で',
  'As text': 'テキストで',
  'Ask anything, or tap the camera.': '何でも聞いてください。カメラをタップしてもOKです。',
  'Asked Sidekick': 'Sidekick に質問',
  'Asking about the part you picked': '選んだ部分について質問中',
  'Asking about the shared picture': '共有した画像について質問中',
  'Asking about your screen': '画面について質問中',
  'Asking about your screen (text only)': '画面について質問中(テキストのみ)',
  'At {time}': '{time} から',
  'Attached: {name}': '添付:{name}',
  'Back camera': '背面カメラ',
  Call: '電話する',
  'Calling in {n} s': '{n} 秒後に発信',
  'Camera memory is off': 'カメラの記憶はオフです',
  'Camera permission is needed.': 'カメラの許可が必要です。',
  Cancelled: 'キャンセルしました',
  'Captured · keep holding to add a voice note':
    '撮影しました · 押し続けると音声メモを追加できます',
  Copied: 'コピーしました',
  Copy: 'コピー',
  "Couldn't connect. Check your internet and try again.":
    '接続できませんでした。インターネット接続を確認して、もう一度お試しください。',
  "Couldn't cut that part out.": 'その部分を切り抜けませんでした。',
  "Couldn't hear you. {reason}": '聞き取れませんでした。{reason}',
  "Couldn't keep that.": '保存できませんでした。',
  "Couldn't open the file picker.": 'ファイル選択を開けませんでした。',
  "Couldn't read the screen (the app on screen may block it, or Read the screen text is off in Settings).":
    '画面を読み取れませんでした(表示中のアプリがブロックしているか、設定で「画面のテキストを読む」がオフです)。',
  "Couldn't save the sheet.": 'シートを保存できませんでした。',
  "Couldn't save. {reason}": '保存できませんでした。{reason}',
  "Couldn't start listening. {reason}": '聞き取りを開始できませんでした。{reason}',
  "Couldn't start the live camera.": 'ライブカメラを開始できませんでした。',
  "Couldn't take the photo. {reason}": '写真を撮れませんでした。{reason}',
  "Couldn't take the video. {reason}": '動画を撮影できませんでした。{reason}',
  'Delete this exchange?': 'このやり取りを削除しますか?',
  'Delete this moment?': 'この瞬間を削除しますか?',
  'Deleted that moment.': 'その瞬間を削除しました。',
  'Deleted. The chat’s summary is being written again without it.':
    '削除しました。チャットの要約を、削除した内容なしで書き直しています。',
  'Deleted. The chat’s summary was cleared, as it could have held it.':
    '削除しました。チャットの要約に含まれていた可能性があるため、要約を消去しました。',
  "Didn't work": 'うまくいきませんでした',
  Document: 'ドキュメント',
  'E-book': '電子書籍',
  'Earlier conversation': '以前の会話',
  Editing: '編集中',
  'Editing a queued message: it waits until you send.':
    '待機中のメッセージを編集中です。送信するまで待機します。',
  'Editing your last question: sending replaces it and its answer.':
    '直前の質問を編集中です。送信すると、その質問と回答が置き換わります。',
  'Email it': 'メールで送る',
  File: 'ファイル',
  'File {i} of {n}: {status}': 'ファイル {i}/{n}:{status}',
  'From earlier in this chat, {day}: {quote}. Go to it':
    'このチャットの以前の内容、{day}:{quote}。そこへ移動',
  'From your memory · {label}': 'あなたの記憶から · {label}',
  'Front camera': '前面カメラ',
  'Getting ready, sends by itself': '準備中。自動で送信されます',
  'Getting ready…': '準備中…',
  'Getting ready, about {n} s…': '準備中、あと約{n}秒…',
  'Thinking…': '考え中…',
  'Loading the model…': 'モデルを読み込み中…',
  'Loading model…': 'モデルを読み込み中…',
  'Testing {chip} (first run only)…': '{chip}をテスト中（初回のみ）…',
  'How can I help?': 'どうしましたか?',
  'I couldn’t make the file.': 'ファイルを作成できませんでした。',
  'I couldn’t read that to answer. Try sending it again.':
    '読み取れず、回答できませんでした。もう一度送ってみてください。',
  "I didn't catch that.": '聞き取れませんでした。',
  "I stopped to listen, but didn't catch what you said. Please say it again.":
    '聞くために止まりましたが、聞き取れませんでした。もう一度お願いします。',
  'Instructions only: nothing around you is transcribed; say “Sidekick …” or hold the mic.':
    '指示のみ:周囲の音は書き起こされません。「Sidekick …」と言うか、マイクを押し続けてください。',
  'Interrupted — check before trying again.': '中断されました。もう一度試す前に確認してください。',
  'It waits until this answer is finished': 'この回答が終わるまで待機します',
  'Keep it': '残す',
  'Let go to send, slide away to keep': '離すと送信、横にスライドすると保持',
  'Let go when done': '終わったら離す',
  'Listen is on with Instructions only: I wait for {wake} and nothing else around you is written down or kept. {ask}':
    '聞き取りはオンで、指示のみです。{wake} を待ち、周囲の音は書き留めたり保存したりしません。{ask}',
  'Listen is on: I write down what is said around you and keep it, with short notes of each conversation, in Memory (the menu at the top left). {ask} Anything else you say is kept, not answered.':
    '聞き取りはオンです。周囲の会話を書き留め、会話ごとの短いメモと一緒に「記憶」(左上のメニュー)に保存します。{ask} それ以外の発言は保存されますが、返答はしません。',
  'Listen is on: what is said around you is shown here as it is heard, but not kept. {ask} Anything else you say is not answered.':
    '聞き取りはオンです。周囲の会話は聞こえた順にここに表示されますが、保存されません。{ask} それ以外の発言には返答しません。',
  'Listening paused. Tap to resume.': '聞き取りを一時停止中です。タップで再開します。',
  'Listening {time}': '聞き取り中 {time}',
  'Listening, tap when done': '聞き取り中、終わったらタップ',
  'Listening. {hint}': '聞き取り中。{hint}',
  'Long-press to select text': '長押しでテキストを選択',
  'Look it up online': 'オンラインで調べる',
  'Microphone permission is needed.': 'マイクの許可が必要です。',
  'New conversation, {gap}': '新しい会話、{gap}',
  Next: '次',
  'No screenshot to save (the app on screen may block them).':
    '保存できるスクリーンショットがありません(表示中のアプリがブロックしている可能性があります)。',
  'Not keeping video: storage is low. {cam}': '動画は保存していません:空き容量が少ないです。{cam}',
  'Nothing heard yet.': 'まだ何も聞こえていません。',
  'Nothing you say here is saved.': 'ここで話した内容は何も保存されません。',
  Notification: '通知',
  'Off the record: nothing is saved. Leave it to save photos.':
    'オフレコ:何も保存されません。写真を保存するには、このモードを終了してください。',
  Offline: 'オフライン',
  'Offline · no internet': 'オフライン · インターネットなし',
  'Offline: answers come only from this phone. Tap to allow online lookup.':
    'オフライン:回答はこのスマホの中だけから出します。タップするとオンライン検索を許可します。',
  'Offline: no internet. Answers come only from this phone.':
    'オフライン:インターネットに接続していません。回答はこのスマホの中だけから出します。',
  'One-time setup': '初回セットアップ',
  Online: 'オンライン',
  'Online: questions may be looked up on Wikipedia and DuckDuckGo. Tap to go offline.':
    'オンライン:質問を Wikipedia と DuckDuckGo で調べることがあります。タップするとオフラインにします。',
  'Only hear what I say to Sidekick': 'Sidekick への話しかけだけを聞く',
  'Open saved facts': '保存した情報を開く',
  'Open {title}': '{title} を開く',
  'Opening the browser…': 'ブラウザを開いています…',
  'Opening the file…': 'ファイルを開いています…',
  'Opens in your browser': 'ブラウザで開きます',
  'Opens your email app with a draft saying the reason and what was asked for. You can change it before sending; the picture isn’t attached. Reports help make the picture tool safer.':
    'メールアプリを開き、理由と依頼内容を書いた下書きを表示します。送信前に編集できます。画像は添付されません。報告は画像ツールをより安全にするのに役立ちます。',
  PDF: 'PDF',
  'PDF · {name}': 'PDF · {name}',
  'Pause when done': '終わったら間を空ける',
  'Paused while the phone is locked': 'スマホのロック中は一時停止',
  'Paused. {cam} is not filming': '一時停止中。{cam} は撮影していません',
  'Person {n}': '人物 {n}',
  'Photo {name}': '写真 {name}',
  Picture: '画像',
  'Picture Sidekick drew': 'Sidekick が描いた画像',
  'Picture from {time}': '{time} の画像',
  'Play video {name}': '動画 {name} を再生',
  'Play video {name}, {length}': '動画 {name}(長さ {length})を再生',
  Queued: '待機中',
  'Reading the recording': '録音を読み取り中',
  'Reading the screen…': '画面を読み取り中…',
  'Reading the video': '動画を読み取り中',
  'Reading {name}…': '{name} を読み取り中…',
  'Reading {name}… {pct}%': '{name} を読み取り中… {pct}%',
  'Reading… {pct}%': '読み取り中… {pct}%',
  Recording: '録音',
  'Recording · {name}': '録音 · {name}',
  'Remove {label}': '{label} を削除',
  'Report this picture': 'この画像を報告',
  'Routine: {name}': 'ルーティン:{name}',
  'Saved photo': '写真を保存しました',
  'Saved photo with note: “{note}”': 'メモ付きで写真を保存しました:「{note}」',
  'Saved screenshot': 'スクリーンショットを保存しました',
  'Scheduling in {n} s': '{n} 秒後に予約',
  Screen: '画面',
  'Search with Google Lens': 'Google レンズで検索',
  'Selected text · {text}': '選択したテキスト · {text}',
  'Send now': '今すぐ送信',
  'Send the report?': '報告を送りますか?',
  'Sending in {n} s': '{n} 秒後に送信',
  'Share as PDF': 'PDF として共有',
  'Share as a Word file': 'Word ファイルとして共有',
  'Share chat from here': 'ここからチャットを共有',
  'Share the PDF anyway': 'それでも PDF を共有',
  'Share {name}': '{name} を共有',
  'Shared to Sidekick. Keep it to ask about later?':
    'Sidekick に共有されました。後で質問できるように残しますか?',
  'Show what is heard, here': '聞こえた内容をここに表示',
  'Show {n} more': 'さらに {n} 件を表示',
  'Shows what was said before': '以前の発言を表示します',
  "Sidekick couldn't read or save that just now. Try again.":
    'Sidekick は今、それを読み取れないか保存できませんでした。もう一度お試しください。',
  'Sidekick downloads its AI once ({size}, best on Wi-Fi), then runs on this phone.':
    'Sidekick は AI を一度だけダウンロードし({size}、Wi-Fi 推奨)、その後はこのスマホ上で動作します。',
  'Sidekick needs your permission for that. You can allow it in Settings.':
    'これには許可が必要です。設定で許可できます。',
  Slides: 'スライド',
  'Slowed down to save battery': 'バッテリー節約のため低速化中',
  'Slowed down: the phone is short of memory': '低速化中:スマホのメモリが不足しています',
  'Slowed down: the phone is warm': '低速化中:スマホが熱くなっています',
  'Some letters here can’t be shown in a PDF made on the phone (they would show as “?”). A Word file keeps every script.':
    'ここには、スマホで作る PDF では表示できない文字があります(「?」になります)。Word ファイルならすべての文字を保てます。',
  'Something went wrong answering that. Try again.':
    '回答中に問題が発生しました。もう一度お試しください。',
  'Something went wrong. Try again.': '問題が発生しました。もう一度お試しください。',
  'A file Sidekick needs arrived damaged or changed, so it was deleted. Try again, on Wi-Fi if you can.':
    'Sidekickに必要なファイルが破損または変更された状態で届いたため、削除しました。できればWi-Fiで、もう一度お試しください。',
  'Sorry, looking at the picture took too long on this phone, so I stopped. Please try again, or ask about the text in it.':
    '申し訳ありません。このスマホで画像を見るのに時間がかかりすぎたため、中止しました。もう一度試すか、画像内の文字について質問してください。',
  'Sorry, that took too long on this phone, so I stopped. Please try again.':
    '申し訳ありません。このスマホでは時間がかかりすぎたため、中止しました。もう一度お試しください。',
  'Sources · {n}': '出典 · {n}',
  Spreadsheet: 'スプレッドシート',
  'Stopped.': '停止しました。',
  'Stops listening and asks what you said': '聞き取りを止めて、話した内容を質問します',
  'Stops listening and sends what you said': '聞き取りを止めて、話した内容を送信します',
  'Stops listening and sends what you said. It waits until this answer is finished.':
    '聞き取りを止めて、話した内容を送信します。この回答が終わるまで待機します。',
  'Stops listening. Your words stay in the box to edit or send.':
    '聞き取りを止めます。話した内容は入力欄に残り、編集や送信ができます。',
  'Stops the answer being written': '回答の作成を止めます',
  'Subject: {subject}': '件名:{subject}',
  Talk: '話す',
  'Tap Send when done': '終わったら送信をタップ',
  'Tap the mic when done': '終わったらマイクをタップ',
  'Tap to stop reading aloud. Long-press to select text':
    'タップで読み上げを停止。長押しでテキストを選択',
  'Tap to talk, then tap Send. Or hold to talk and let go to send.':
    'タップして話し、送信をタップします。または押し続けて話し、離すと送信します。',
  'Tell the developer this picture is harmful or wrong':
    'この画像が有害または不適切であることを開発者に伝えます',
  Text: 'テキスト',
  'That app is no longer waiting for the text. Copy it instead.':
    'そのアプリはもうテキストを待っていません。代わりにコピーしてください。',
  "The AI didn't load. {reason}": 'AI を読み込めませんでした。{reason}',
  'The answer is in Sidekick on your phone.': '回答はスマホの Sidekick にあります。',
  'The photo that would be sent to Google Lens': 'Google レンズに送られる写真',
  'The picture, the video of it and what was written down about it are removed from this phone.':
    '画像、その動画、そして書き留めた内容がこのスマホから削除されます。',
  'The question and its answer leave the chat and memory.':
    '質問とその回答はチャットと記憶から削除されます。',
  'The question and its answer leave the chat and memory. If the chat’s running summary held it, the summary is written again from what is left.':
    '質問とその回答はチャットと記憶から削除されます。チャットの要約に含まれていた場合は、残った内容から要約を書き直します。',
  'The video file is no longer on this phone, so it can’t be played here.':
    '動画ファイルがこのスマホにないため、ここでは再生できません。',
  "There isn't enough room on this phone. Free some space, then try again.":
    'このスマホの空き容量が足りません。容量を空けてから、もう一度お試しください。',
  'Thought {n} s': '{n} 秒考えました',
  'To ask me something, say {wake} first, or use the mic or the keyboard.':
    '何かを聞くには、先に {wake} と言うか、マイクやキーボードを使ってください。',
  'To: {recipients}': '宛先:{recipients}',
  Today: '今日',
  'Transcribing…': '文字起こし中…',
  'Turning it into text on this phone… {pct}%. You can leave the app; it carries on.':
    'このスマホでテキストに変換中… {pct}%。アプリを離れても処理は続きます。',
  'Turning its speech into text on this phone… {pct}%. You can leave the app; it carries on.':
    'このスマホで音声をテキストに変換中… {pct}%。アプリを離れても処理は続きます。',
  'USB camera': 'USB カメラ',
  'Version {i} of {n}': 'バージョン {i}/{n}',
  'Video still': '動画の静止画',
  'Video · {name}': '動画 · {name}',
  'Voice chat ended: I heard nothing.': '音声チャットを終了しました:何も聞こえませんでした。',
  'Voice {id}': '声 {id}',
  'Waiting for internet: sends by itself': 'インターネット待ち:自動で送信されます',
  'Watching. {cam}': '見守り中。{cam}',
  'Web page': 'ウェブページ',
  'Web page · {name}': 'ウェブページ · {name}',
  'What is wrong with it?': '何が問題ですか?',
  'Word document': 'Word 文書',
  Yesterday: '昨日',
  'Your note': 'あなたのメモ',
  Zip: 'Zip',
  'a video link': '動画のリンク',
  'answered in {n} s': '{n} 秒で回答',
  'at {time}': '{time}',
  'just now': 'たった今',
  'low {temp}': '最低 {temp}',
  'not saved': '未保存',
  'not sent': '未送信',
  'yesterday at {time}': '昨日 {time}',
  '{action} in {app}': '{app} で{action}',
  '{a} and {b}': '{a}と{b}',
  '{day} at {time}': '{day} {time}',
  '{error} Close it with the ✕ to ask about something else.':
    '{error} ✕ で閉じると、別のことを質問できます。',
  '{hours} {minutes} later': '{hours}{minutes}後',
  '{h} h later': '{h} 時間後',
  '{h} h {m} min later': '{h} 時間 {m} 分後',
  '{i} of {n} · {question}': '{i}/{n} · {question}',
  '{label} attached': '{label} を添付済み',
  '{label}, available in a moment': '{label}、まもなく使えます',
  '{label}. Hide the sources': '{label}。出典を隠す',
  '{label}. Show the sources': '{label}。出典を表示',
  '{lens} camera': '{lens} カメラ',
  '{n} files': '{n} 件のファイル',
  '{n} hours': '{n} 時間',
  '{n} messages are waiting their turn.': '{n} 件のメッセージが順番待ちです。',
  '{n} messages, up to the latest.': '{n} 件のメッセージ(最新まで)。',
  '{n} min ago': '{n} 分前',
  '{n} min later': '{n} 分後',
  '{n} minutes': '{n} 分',
  '{n} minutes ago': '{n} 分前',
  '{reason}. {cam}': '{reason}。{cam}',
  '{span} later': '{span}後',
  '{status} · {n} s': '{status} · {n} 秒',
  '{type} · {name}': '{type} · {name}',
  '{who}, {when}: {text}': '{who}、{when}:{text}',
  '…and {n} more': '…ほか {n} 件',
  'Listening for “{phrase}”': '「{phrase}」を待っています',
  '24 more European languages heard and translated into English (0.5 GB on Wi-Fi).':
    'ヨーロッパの他の24言語を聞き取り、英語に翻訳します(Wi-Fi で 0.5 GB)。',
  '480p video (about 0.27 GB an hour) and fewer frames, for longer on one charge.':
    '480p の動画(1時間あたり約 0.27 GB)でフレーム数も減らし、1回の充電で長持ちさせます。',
  'A SearXNG address (https) used for online lookups; empty for none.':
    'オンライン検索に使う SearXNG のアドレス(https)。空欄なら使いません。',
  'A Sidekick keyboard with a microphone: tap it and speak to type in any app (switched on in the phone’s keyboard settings).':
    'マイク付きの Sidekick キーボード。タップして話すと、どのアプリでも入力できます(スマホのキーボード設定でオンにします)。',
  'A card asks first each time Sidekick reads or uses another app or phone function; sending, sharing or deleting always asks, even when this is off.':
    'Sidekick が他のアプリやスマホの機能を読み取ったり使ったりするたびに、先にカードで確認します。送信・共有・削除は、これがオフでも必ず確認します。',
  'A light tick on send, cancel and when listening starts.':
    '送信・キャンセル・聞き取り開始時に軽く振動します。',
  'A plugged-in USB camera or the phone camera.': '接続した USB カメラ、またはスマホのカメラ。',
  'A read-only copy of your contacts, for numbers and naming voices.':
    '連絡先の読み取り専用コピーです。電話番号の検索や声の名前付けに使います。',
  'A searchable memory copy of events; asking about your calendar works without it.':
    '予定を記憶に検索できる形でコピーします。カレンダーへの質問はこれがなくても使えます。',
  'A shortcut with that name in the Shortcuts app':
    '「ショートカット」アプリにある、その名前のショートカット',
  'Add a folder (the folder picker opens) or remove one by name.':
    'フォルダを追加する(フォルダ選択が開きます)か、名前を指定して削除します。',
  'Add a photo folder (the folder picker opens) or remove one by name.':
    '写真フォルダを追加する(フォルダ選択が開きます)か、名前を指定して削除します。',
  'Add and change events': '予定の追加と変更',
  'Add files (the file picker opens) or remove one by name.':
    'ファイルを追加する(ファイル選択が開きます)か、名前を指定して削除します。',
  'Add the Ask Sidekick tile.': '「Sidekick に聞く」タイルを追加します。',
  'Add the Sidekick widget.': 'Sidekick ウィジェットを追加します。',
  'Add the place you are at now, or remove one by name.':
    '今いる場所を追加するか、名前を指定して削除します。',
  'After a 5 s countdown, at once, or ask first.':
    '5 秒のカウントダウンの後、すぐに、または先に確認します。',
  'After you tap the mic, stop listening when you pause for a few seconds.':
    'マイクをタップした後、数秒間話を止めると聞き取りを終了します。',
  'Alarms and timers': 'アラームとタイマー',
  'All memories, people, facts, photos, video, settings and models.':
    'すべての記憶、人物、情報、写真、動画、設定、モデル。',
  'An encrypted backup file to keep, and restoring from one.':
    '保管用の暗号化バックアップファイルと、そこからの復元。',
  'An iPhone doesn’t let an app read the sound of another app or of a call, so I can’t subtitle what the phone is playing. Live captions can show what the microphone hears, so play it out loud next to the phone.':
    'iPhone では、アプリが他のアプリや通話の音を読み取ることができないため、スマホで再生中の音声に字幕をつけることはできません。ライブ字幕ならマイクが聞いた音を表示できるので、スマホの近くで音を出してください。',
  'Android asks before Sidekick may read what the phone is playing. You said no, so subtitles are off. Tap Start to be asked again.':
    'Android は、スマホで再生中の音声を Sidekick が読み取る前に確認します。許可しなかったため、字幕はオフです。もう一度確認するには「開始」をタップしてください。',
  'Android gives the phone’s playing sound only to apps with the microphone permission. Allow the microphone for Sidekick, then tap Start.':
    'Android は、再生中の音声をマイクの許可があるアプリにだけ渡します。Sidekick にマイクを許可してから「開始」をタップしてください。',
  'Android only': 'Android のみ',
  'Android’s Alarms & reminders permission, so nothing runs late.':
    'Android の「アラームとリマインダー」の権限です。これで遅れずに実行されます。',
  'Answer about birthdays': '誕生日についての質問に答える',
  'Answer about your steps, distance, sleep, heart rate and workouts from the phone’s health data.':
    'スマホの健康データから、歩数・距離・睡眠・心拍数・運動について答えます。',
  'Answer about your steps, distance, sleep, heart rate and workouts from the phone’s health data. Read when you ask; nothing is stored or sent.':
    'スマホの健康データから、歩数・距離・睡眠・心拍数・運動について答えます。質問されたときだけ読み取り、保存も送信もしません。',
  'Answer from your calendar and add or change events after you confirm.':
    'カレンダーから答え、確認後に予定を追加・変更します。',
  'Apple Health permission for each kind of data (asked the first time)':
    'データの種類ごとの Apple ヘルスケアの許可(初回に確認します)',
  'Apple Home didn’t give me your home. Allow Sidekick under Settings → Privacy & Security → HomeKit, and check the home is set up in the Home app.':
    'Apple ホームから家の情報を取得できませんでした。「設定」→「プライバシーとセキュリティ」→「HomeKit」で Sidekick を許可し、ホームアプリで家が設定されているか確認してください。',
  'Apple Home refused that.': 'Apple ホームに拒否されました。',
  'Ask me, allow, or Wi-Fi only.': '確認する、許可する、Wi-Fi のみのいずれか。',
  'Audio for listening back (about 7 MB an hour of speech).':
    '聞き返し用の音声(音声1時間あたり約 7 MB)。',
  'Back up to Google Drive': 'Google ドライブにバックアップ',
  'Battery, storage and phone status': 'バッテリー、ストレージ、スマホの状態',
  'Battery, storage, memory, what is switched on (Bluetooth, Wi-Fi, sound, display), steps and screen time when you ask; read or copy the clipboard; ring the phone when you can’t find it.':
    'バッテリー、ストレージ、メモリ、オンになっているもの(Bluetooth、Wi-Fi、音、画面)、歩数、画面の使用時間を質問に応じて答えます。クリップボードの読み取りとコピー、見つからないときの呼び出しにも対応します。',
  'Calendar permission (asked the first time)': 'カレンダーの許可(初回に確認します)',
  'Call someone after you tap Call.': '「電話する」をタップした後に誰かに電話をかけます。',
  'Call straight away (no dialler step)': 'すぐに発信(ダイヤル画面を経由しない)',
  'Camera frames remembered each second.': '1秒ごとに記憶するカメラのフレーム数。',
  'Camera, headphone or phone microphone.': 'カメラ、ヘッドホン、またはスマホのマイク。',
  'Captions need a newer version of the app.':
    '字幕を使うには、アプリの新しいバージョンが必要です。',
  'Save, change and delete contacts (you confirm each one)':
    '連絡先の保存・変更・削除(1件ずつ確認します)',
  'Contacts permission (asked the first time)': '連絡先の許可(初回に確認します)',
  'Control playback': '再生を操作',
  'Copy all your data to a folder you choose.': 'すべてのデータを選んだフォルダにコピーします。',
  'Delete what Sidekick learned of how you sound; it learns it again from your next questions.':
    'Sidekick が覚えたあなたの声の特徴を削除します。次の質問からまた学習します。',
  'Delete what was read from your photos; it is read again, newest first.':
    '写真から読み取った内容を削除します。新しいものから順に再度読み取ります。',
  'Do Not Disturb': 'おやすみモード',
  'Do Not Disturb access and "Modify system settings" (asked the first time)':
    '「サイレントモード」へのアクセスと「システム設定の変更」(初回に確認します)',
  'Download better AI models on Wi-Fi while charging and switch automatically.':
    '充電中に Wi-Fi でより良い AI モデルをダウンロードし、自動で切り替えます。',
  'Email (Gmail)': 'メール(Gmail)',
  Event: '予定',
  'Events you ask for: added after a 5 s countdown, at once, or ask first (messages, emails and calls always wait for your tap).':
    '依頼した予定:5 秒のカウントダウン後、すぐに、または先に確認して追加します(メッセージ、メール、通話は常にタップを待ちます)。',
  'Every remembered position and the town names on memories.':
    '記憶している位置情報すべてと、記憶に付いた地名。',
  'Everything from the last few minutes or hours, or from between two times.':
    '直近の数分または数時間、または2つの時刻の間のすべて。',
  'Everything from the last hour.': '直近1時間のすべて。',
  'Everything from today.': '今日のすべて。',
  'Everything kept from notes, folders, calendar, contacts or notifications.':
    'メモ、フォルダ、カレンダー、連絡先、通知から保存したものすべて。',
  'Face ID or the iPhone’s passcode to open Sidekick.':
    'Face ID または iPhone のパスコードで Sidekick を開きます。',
  'Face, fingerprint or the phone’s PIN to open Sidekick.':
    '顔、指紋、またはスマホの PIN で Sidekick を開きます。',
  'Find my phone (rings for 30 s)': 'スマホを探す(30 秒間鳴らします)',
  'Find numbers and email addresses for the people you name, and change or delete a contact after you confirm.':
    '名前を挙げた人の電話番号やメールアドレスを調べ、確認後に連絡先を変更・削除します。',
  'Find photos and screenshots by what they show and the words in them.':
    '写真やスクリーンショットを、写っているものや含まれる文字から探します。',
  'Frees 0.7 GB; pictures already made stay.': '0.7 GB が空きます。作成済みの画像は残ります。',
  'Google Tasks': 'Google ToDo リスト',
  'Google could not be reached. Check the internet and try again.':
    'Google に接続できませんでした。インターネット接続を確認して、もう一度お試しください。',
  'Google does not recognise this build of Sidekick (its app name and signing key are not registered for Google sign-in), so it cannot connect. Builds from the store can.':
    'Google はこのビルドの Sidekick を認識しません(アプリ名と署名キーが Google ログイン用に登録されていません)。そのため接続できません。ストア版なら接続できます。',
  'Google sign-in failed, so it stays off.': 'Google ログインに失敗したため、オフのままです。',
  'Google sign-in is not available on this phone.':
    'このスマホでは Google ログインを利用できません。',
  'Google sign-in is not set up in this build.':
    'このビルドでは Google ログインが設定されていません。',
  'Google sign-in was cancelled, so it stays off.':
    'Google ログインがキャンセルされたため、オフのままです。',
  'Headphones or the phone speaker.': 'ヘッドホンまたはスマホのスピーカー。',
  Health: 'ヘルスケア',
  'Health Connect, and its permission for each kind of data (asked the first time)':
    'Health Connect と、データの種類ごとの許可(初回に確認します)',
  'Higher reads small text better but answers more slowly.':
    '高いほど小さな文字をうまく読めますが、回答は遅くなります。',
  'How fast answers are spoken, 50% to 200%.': '回答を読み上げる速さ(50%〜200%)。',
  'I couldn’t reach Apple Home. Open the Home app and check the home and its hub (Apple TV or HomePod) are online.':
    'Apple ホームに接続できませんでした。ホームアプリを開き、家とそのハブ(Apple TV または HomePod)がオンラインか確認してください。',
  'I couldn’t reach your Home Assistant box. Check that the phone is on your home Wi-Fi and the address in Settings → Connections → Smart home is right.':
    'Home Assistant に接続できませんでした。スマホが自宅の Wi-Fi に接続されているか、「設定」→「接続」→「スマートホーム」のアドレスが正しいか確認してください。',
  'In driving and walking mode, say who is calling and answer or decline when you say so.':
    '運転・歩行モードでは、誰からの電話か読み上げ、あなたの指示で応答または拒否します。',
  'Keep photos you ask about, so later questions can look again.':
    '質問した写真を保存し、後の質問でもう一度見られるようにします。',
  'Keep the text of other apps’ notifications.': '他のアプリの通知のテキストを保存します。',
  'Keep transcripts of what is said around you while listening.':
    '聞き取り中に周囲で話された内容の文字起こしを保存します。',
  'Keep your Sidekick to-dos and reminders in step with Google Tasks, both ways.':
    'Sidekick の ToDo とリマインダーを Google ToDo リストと双方向で同期します。',
  'Keep your Sidekick to-dos and reminders in step with Google Tasks, both ways. Sends only the to-do titles, dates and done state.':
    'Sidekick の ToDo とリマインダーを Google ToDo リストと双方向で同期します。送るのは ToDo のタイトル、日付、完了状態だけです。',
  'Languages whose speech model is kept for interpreting.':
    '通訳のために音声モデルを保持している言語。',
  'Lets Sidekick add, read, tick off, change and delete reminders in the iPhone’s Reminders app; asked the first time you need it.':
    'iPhone の「リマインダー」アプリで、Sidekick がリマインダーの追加、読み取り、完了、変更、削除をできるようにします。必要になった最初のときに確認します。',
  'Lets Sidekick change a contact’s number, email, name or company and delete a contact, each only after you confirm on a card; asked the first time you need it.':
    '連絡先の電話番号、メール、名前、会社名の変更と連絡先の削除を Sidekick に許可します。いずれもカードで確認した後にのみ実行します。必要になった最初のときに確認します。',
  'Lets Sidekick change the screen brightness when you ask.':
    '頼まれたときに Sidekick が画面の明るさを変更できるようにします。',
  'Lets Sidekick find and show your photos when you ask.':
    '頼まれたときに Sidekick があなたの写真を探して表示できるようにします。',
  'Lets Sidekick find the number or email of a person you name.':
    '名前を挙げた人の電話番号やメールアドレスを Sidekick が調べられるようにします。',
  'Lets Sidekick read and answer your messages and control music.':
    'Sidekick がメッセージを読んで返信し、音楽を操作できるようにします。',
  'Lets Sidekick read your calendar and change events after you confirm.':
    'Sidekick がカレンダーを読み取り、確認後に予定を変更できるようにします。',
  'Lets Sidekick say where you are and what is near.':
    'あなたの現在地と近くにあるものを Sidekick が答えられるようにします。',
  'Lets Sidekick see how long each app was open, for screen time.':
    '画面使用時間のために、各アプリがどれだけ開かれていたかを Sidekick が確認できるようにします。',
  'Lets Sidekick show reminders and answers that were waiting.':
    '待っていたリマインダーや回答を Sidekick が表示できるようにします。',
  'Lets Sidekick start a call itself, after you confirm on a card.':
    'カードで確認した後、Sidekick が自分で電話をかけられるようにします。',
  'Lets Sidekick switch Do Not Disturb on and off when you ask.':
    '頼まれたときに Sidekick がサイレントモードをオン・オフできるようにします。',
  'Listen is on: it keeps what it usually keeps. These captions are not saved unless you tap Keep.':
    '聞き取りがオンです。通常どおり保存されるものは保存されます。この字幕は「残す」をタップしない限り保存されません。',
  'Listening pauses every day between the start and end times.':
    '聞き取りは毎日、開始時刻から終了時刻の間は一時停止します。',
  'Location track, named places and parking, kept on the phone.':
    '位置の履歴、名前を付けた場所、駐車位置を、スマホの中に保存します。',
  'Look things up on Wikipedia and DuckDuckGo (sends only the question).':
    'Wikipedia と DuckDuckGo で調べます(送るのは質問だけです)。',
  'Look up contacts': '連絡先を調べる',
  'Make Sidekick the assistant this phone opens, in place of the built-in one.':
    'このスマホが開くアシスタントを、標準のものから Sidekick に変更します。',
  'Maps and directions': '地図と経路案内',
  'Media & Apple Music (asked the first time)': 'メディアと Apple Music(初回に確認します)',
  'Media & Apple Music, for songs in your music library (asked the first time)':
    'メディアと Apple Music(ミュージックライブラリの曲用、初回に確認します)',
  Messages: 'メッセージ',
  'Microphone permission is needed for captions.': '字幕にはマイクの許可が必要です。',
  'Microphone permission is needed for captions. Android won’t ask again: allow it in the phone’s settings.':
    '字幕にはマイクの許可が必要です。Android は再度確認しないため、スマホの設定で許可してください。',
  'Minutes away before the lock asks again.': 'ロックが再度求められるまでの離れている時間(分)。',
  'Motion & Fitness for steps (asked the first time)':
    '歩数用の「モーションとフィットネス」(初回に確認します)',
  'Music and media': '音楽とメディア',
  'No photo reading on battery below this level.':
    'バッテリー残量がこれを下回ると、写真の読み取りを行いません。',
  'Not possible on iPhone: Apple doesn’t allow it':
    'iPhone では利用できません:Apple が許可していません',
  'Notes of each conversation heard with Listen on.':
    '聞き取りがオンのときに聞いた会話ごとのメモ。',
  'Notes you type for Sidekick to remember.': 'Sidekick に覚えてもらうために入力したメモ。',
  'Nothing to subtitle.': '字幕をつけるものがありません。',
  'Notification access for reading and replying': '読み取りと返信のための通知へのアクセス',
  'Older memories are deleted automatically.': '古い記憶は自動的に削除されます。',
  'Only keep other people’s speech after they agree; Automatic follows the local law.':
    '他の人の話し声は、本人の同意後にのみ保存します。「自動」は現地の法律に従います。',
  'Open Sidekick on screen, then try again.':
    'Sidekick を画面に表示してから、もう一度お試しください。',
  'Open Wi-Fi, Bluetooth, data and airplane switches':
    'Wi-Fi、Bluetooth、モバイルデータ、機内モードのスイッチを開く',
  'Open apps by name': 'アプリを名前で開く',
  'Open apps, torch, each volume, the ringer, Do Not Disturb, brightness, auto-rotate, the screen timeout, and "play X on Spotify".':
    'アプリ、ライト、各音量、着信音、サイレントモード、明るさ、自動回転、画面のタイムアウトを操作し、「Spotify で X を再生」にも対応します。',
  'Open apps, torch, each volume, the ringer, Do Not Disturb, brightness, auto-rotate, the screen timeout, and "play X on Spotify". Wi-Fi, Bluetooth, mobile data and airplane mode open their switch: Android doesn’t let apps flip them.':
    'アプリ、ライト、各音量、着信音、サイレントモード、明るさ、自動回転、画面のタイムアウトを操作し、「Spotify で X を再生」にも対応します。Wi-Fi、Bluetooth、モバイルデータ、機内モードはスイッチの画面を開きます。Android ではアプリから切り替えられません。',
  'Open directions': '経路を開く',
  'Open the common apps by name, the torch and the screen brightness, and "play X on Spotify" or "on YouTube": the app opens at the search, and a song from your music library plays at once. iPhone lets apps change nothing else of the phone or see which apps are installed; asked for another switch, Sidekick says where it is.':
    'よく使うアプリを名前で開き、ライトと画面の明るさを操作し、「Spotify で X を再生」「YouTube で再生」にも対応します。アプリは検索画面で開き、ミュージックライブラリの曲はすぐに再生されます。iPhone ではアプリがそれ以外の設定を変更したり、インストール済みのアプリを調べたりできないため、他のスイッチを頼まれた場合は Sidekick がその場所を案内します。',
  'Order a ride (Uber with the destination set; Bolt, Lyft, FREENOW open ready), navigate with Waze, and search YouTube, Spotify, Amazon, the Play Store, Maps or the web.':
    '配車を依頼(Uber は目的地を設定済み、Bolt、Lyft、FREENOW は準備した状態で開きます)、Waze でナビ、YouTube、Spotify、Amazon、Play ストア、地図、ウェブを検索します。',
  'Order a ride (Uber with the destination set; Bolt, Lyft, FREENOW open ready), navigate with Waze, and search YouTube, Spotify, Amazon, the Play Store, Maps or the web. You finish in that app.':
    '配車を依頼(Uber は目的地を設定済み、Bolt、Lyft、FREENOW は準備した状態で開きます)、Waze でナビ、YouTube、Spotify、Amazon、Play ストア、地図、ウェブを検索します。仕上げはそのアプリで行います。',
  'Order a ride (Uber with the destination set; Lyft opens ready), navigate with Waze, and search YouTube, Spotify, Amazon, Maps or the web.':
    '配車を依頼(Uber は目的地を設定済み、Lyft は準備した状態で開きます)、Waze でナビ、YouTube、Spotify、Amazon、地図、ウェブを検索します。',
  'Order a ride (Uber with the destination set; Lyft opens ready), navigate with Waze, and search YouTube, Spotify, Amazon, Maps or the web. You finish in that app.':
    '配車を依頼(Uber は目的地を設定済み、Lyft は準備した状態で開きます)、Waze でナビ、YouTube、Spotify、Amazon、地図、ウェブを検索します。仕上げはそのアプリで行います。',
  'Other apps': 'その他のアプリ',
  'Phone controls': 'スマホの操作',
  'Phone info': 'スマホの情報',
  'Phone permission for straight-away calls (asked the first time)':
    'すぐに発信するための電話の許可(初回に確認します)',
  'Photos you take in Sidekick also go to the phone’s own photos.':
    'Sidekick で撮った写真は、スマホの写真アプリにも保存されます。',
  'Physical activity for steps and Usage access for screen time (asked the first time)':
    '歩数用の身体活動と、画面使用時間用の使用状況へのアクセス(初回に確認します)',
  'Pick which photos Sidekick may see (the phone’s own picker opens).':
    'Sidekick が見てよい写真を選びます(スマホの選択画面が開きます)。',
  "Play from your music library, and play, pause, skip and say what's playing in Apple's Music app.":
    'ミュージックライブラリから再生でき、Apple のミュージックアプリでの再生、一時停止、スキップ、再生中の曲の読み上げもできます。',
  "Play from your music library, and play, pause, skip and say what's playing in Apple's Music app. Other apps can't be controlled on iPhone.":
    'ミュージックライブラリから再生でき、Apple のミュージックアプリでの再生、一時停止、スキップ、再生中の曲の読み上げもできます。他のアプリは iPhone では操作できません。',
  'Play songs, albums and podcasts by name': '曲、アルバム、ポッドキャストを名前で再生',
  "Play, pause, skip, jump ahead or back, and tell you what's playing.":
    '再生、一時停止、スキップ、早送り・巻き戻しを行い、再生中の曲を伝えます。',
  'Propose to-dos, events and reminders from what is said (each waits for approval).':
    '話された内容から ToDo、予定、リマインダーを提案します(いずれも承認を待ちます)。',
  'RSS or Atom feeds (https) read for news questions.':
    'ニュースの質問のために RSS または Atom フィード(https)を読みます。',
  'Read a message aloud and wait for yes before it sends.':
    'メッセージを読み上げ、「はい」を待ってから送信します。',
  'Read and copy the clipboard': 'クリップボードを読み取り・コピーする',
  'Read documents, spreadsheets and PDFs in folders and files you pick.':
    '選んだフォルダやファイルにあるドキュメント、スプレッドシート、PDF を読みます。',
  'Read health data when asked': '頼まれたときにヘルスデータを読み取る',
  'Read my calendar': 'カレンダーを読み取る',
  'Read new messages as they arrive.': '新しいメッセージを届いたときに読み上げます。',
  'Read new messages when asked': '頼まれたときに新しいメッセージを読む',
  'Read new photos a little at a time on battery too (off: only while charging).':
    'バッテリー駆動中も新しい写真を少しずつ読み取ります(オフ:充電中のみ)。',
  'Read notifications when asked': '頼まれたときに通知を読む',
  'Read texts and send them directly (when Sidekick is your assistant)':
    'SMS を読み取り、直接送信する(Sidekick がアシスタントのとき)',
  'Read your notifications to you when you ask.': '頼まれたときに通知を読み上げます。',
  'Read your notifications to you when you ask. Nothing is kept unless you turn on the memory source.':
    '頼まれたときに通知を読み上げます。記憶ソースをオンにしない限り、何も保存されません。',
  'Read, search and draft mail in your own mailbox (IMAP and SMTP); Android only.':
    '自分のメールボックス(IMAP と SMTP)でメールの読み取り、検索、下書きを行います。Android のみ。',
  'Reads what this phone plays, on the phone; nothing is saved unless you tap Keep. Calls, and apps that block capture (most paid video and music apps), stay silent here. Use split screen to watch while you read.':
    'このスマホで再生されている音声をスマホ上で読み取ります。「残す」をタップしない限り何も保存されません。通話や、キャプチャを禁止するアプリ(有料の動画・音楽アプリの多く)の音声は取得できません。分割画面を使うと、読みながら視聴できます。',
  'Recent frames looked at for a question.': '質問のために確認した直近のフレーム。',
  'Recommended for this phone, or a fixed model.': 'このスマホにおすすめ、または固定のモデル。',
  Reminder: 'リマインダー',
  'Reply from Sidekick (through the notification)': 'Sidekick から返信する(通知経由)',
  Rides: '配車',
  'Rolling camera video (about 0.5 GB an hour).': 'カメラの連続ビデオ(1 時間あたり約 0.5 GB)。',
  'Run my automations by name': '自分のオートメーションを名前で実行する',
  'Run your own Tasker tasks by name.': '自分の Tasker タスクを名前で実行します。',
  'Run your own shortcuts from the Shortcuts app by name.':
    '「ショートカット」アプリの自分のショートカットを名前で実行します。',
  'Say answers out loud.': '回答を声に出して読み上げます。',
  'Say what is about to be added and wait for yes.':
    '追加される内容を読み上げ、「はい」を待ちます。',
  "Say what's playing": '再生中の曲を伝える',
  'Screen brightness, rotation and timeout': '画面の明るさ、回転、タイムアウト',
  'Screen time per app': 'アプリごとの画面使用時間',
  'Search and Waze': '検索と Waze',
  'Send emails from Sidekick': 'Sidekick からメールを送る',
  'Send emails you approve from your Gmail account.':
    '承認したメールを Gmail アカウントから送信します。',
  'Send emails you approve from your Gmail account. Sidekick cannot read your mail.':
    '承認したメールを Gmail アカウントから送信します。Sidekick はメールを読むことはできません。',
  'Set alarms and timers': 'アラームとタイマーを設定する',
  'Set alarms and timers in your Clock app.': '時計アプリでアラームとタイマーを設定します。',
  'Show what is said on the main screen while listening (display only).':
    '聞き取り中、話された内容をメイン画面に表示します(表示のみ)。',
  'Shown here only. Nothing is saved unless you tap Keep.':
    'ここにだけ表示されます。「残す」をタップしない限り何も保存されません。',
  'Sign in with Google': 'Google でログイン',
  'Sign in with Google the first time you send': '初めて送信するときに Google でログイン',
  'Small app fixes on Wi-Fi, without an App Store update.':
    'App Store のアップデートなしで、Wi-Fi 経由で小さな修正を適用します。',
  'Small app updates on Wi-Fi; off means the app never contacts Expo.':
    'Wi-Fi 経由で小さなアプリ更新を適用します。オフにすると、アプリは Expo に一切接続しません。',
  'Space left free for the phone.': 'スマホ用に空けておく容量。',
  'Speech Recognition permission is needed for captions.': '字幕には音声認識の許可が必要です。',
  'Speech models are not downloaded yet.': '音声モデルはまだダウンロードされていません。',
  'Spoken answers, read-back and bigger buttons when driving or walking.':
    '運転中や歩行中は、音声での回答、読み返し、大きなボタンを使います。',
  'Spoken answers, read-back and bigger buttons.':
    '音声での回答、読み返し、大きなボタンを使います。',
  'Start directions in your maps app.': '経路案内を地図アプリで開始します。',
  'Steps (from the phone’s step counter)': '歩数(スマホの歩数計から)',
  'Still frames from the camera.': 'カメラの静止フレーム。',
  'Stop reading new photos and files for now.':
    '新しい写真とファイルの読み取りを一時的に止めます。',
  'Subtitles for playing audio need Android 10 or later.':
    '再生中の音声の字幕には Android 10 以降が必要です。',
  'Subtitles for what the phone is playing need Android 10 or later. Live captions can show what the microphone hears instead.':
    'スマホで再生中の音声の字幕には Android 10 以降が必要です。代わりに、ライブ字幕でマイクが聞いた内容を表示できます。',
  'Subtitles: {from} → {to}': '字幕:{from} → {to}',
  'Subtitles: {name}': '字幕:{name}',
  'Suggest saving facts about health, beliefs, sexuality, politics or money.':
    '健康、信条、性、政治、お金に関する事柄の保存を提案します。',
  'Suggest the local language when you are in another country, and get it on Wi-Fi.':
    '別の国にいるときに現地の言語を提案し、Wi-Fi で取得します。',
  'Switch lights, heating and other devices through Apple Home (iPhone) or your own Home Assistant box on your Wi-Fi.':
    'Apple ホーム(iPhone)または Wi-Fi 上の自分の Home Assistant 経由で、照明、暖房、その他の機器を操作します。',
  'Sync with Google Tasks': 'Google ToDo リストと同期する',
  'Tasker, with Preferences → Misc → Allow External Access turned on':
    'Tasker(「設定」→「その他」→「外部アクセスを許可」をオンにしてください)',
  'Tell me with a notification when a task finishes or needs me while Sidekick is not open.':
    'Sidekick が開かれていないときに、タスクが完了したり私の操作が必要になったりしたら通知で知らせます。',
  'That address answered, but not as Home Assistant. Check the address in Settings → Connections → Smart home.':
    'そのアドレスは応答しましたが、Home Assistant ではありませんでした。「設定」→「接続」→「スマートホーム」のアドレスを確認してください。',
  'The address and access token of your Home Assistant box; entered on the Smart home page.':
    'Home Assistant のアドレスとアクセストークン。スマートホームのページで入力します。',
  'The language of the app’s text and of answers; Recommended follows the phone.':
    'アプリの文言と回答の言語。「おすすめ」はスマホの設定に従います。',
  'The live camera keeps remembering with the screen off.':
    'ライブカメラは、画面がオフでも記憶を続けます。',
  'The natural voice or the phone’s own voice.': '自然な音声、またはスマホ標準の音声。',
  'The optional 0.7 GB model for making pictures; its terms are shown first.':
    '画像を作るための任意の 0.7 GB モデル。最初に利用条件が表示されます。',
  'The servers, user name and app password of your mailbox; entered on the Mail page.':
    'メールボックスのサーバー、ユーザー名、アプリパスワード。メールのページで入力します。',
  'The small pictures that stay after stills are deleted.':
    '静止フレームを削除した後に残る小さな画像。',
  'The {language} speech model isn’t on this phone yet. Open the interpreter for {language} once to download it, then come back.':
    '{language} の音声モデルはまだこのスマホにありません。{language} の通訳を一度開いてダウンロードしてから、戻ってきてください。',
  'Things Sidekick does by itself; pause, resume or delete one by name.':
    'Sidekick が自動で行うこと。名前を指定して一時停止、再開、削除ができます。',
  'Time each chip again on the next question and use the fastest.':
    '次の質問で各チップの速度をもう一度測り、最も速いものを使います。',
  'To-do': 'ToDo',
  Torch: 'ライト',
  'Use memories but save nothing until you leave it (or restart).':
    '記憶は使いますが、モードを終了する(または再起動する)まで何も保存しません。',
  'Volume and ringer': '音量と着信音',
  'What you say to start a question.': '質問を始めるときに言う言葉。',
  'WhatsApp, Messages, Telegram, Signal: read new messages, reply from the chat, start new conversations.':
    'WhatsApp、メッセージ、Telegram、Signal:新しいメッセージを読み、チャットから返信し、新しい会話を始めます。',
  'When listening pauses (24-hour time).': '聞き取りを一時停止する時刻(24 時間表記)。',
  'When listening starts again (24-hour time).': '聞き取りを再開する時刻(24 時間表記)。',
  'Where new notes are kept: in Sidekick, or handed to a notes app on your phone.':
    '新しいメモの保存先:Sidekick 内、またはスマホのメモアプリに渡します。',
  'Where new reminders and to-dos are kept: Sidekick’s own list, or the iPhone’s Reminders app.':
    '新しいリマインダーと ToDo の保存先:Sidekick の専用リスト、または iPhone の「リマインダー」アプリ。',
  'Where the phone was while Sidekick was open, kept on the phone.':
    'Sidekick が開いていた間にスマホがあった場所を、スマホの中に保存します。',
  'Which side of the phone films.': 'スマホのどちら側で撮影するか。',
  'Who called and missed calls (when Sidekick is your assistant)':
    '誰から着信があったか、不在着信(Sidekick がアシスタントのとき)',
  'With other people: nothing around you is transcribed or kept.':
    '他の人と一緒のとき:周囲の音声は文字起こしも保存もされません。',
  'Write new messages (opens the app ready to send)':
    '新しいメッセージを作成する(送信できる状態でアプリを開きます)',
  'Write what each stored frame shows while idle, so later questions work.':
    'アイドル中に、保存した各フレームの内容を書き出し、後の質問に答えられるようにします。',
  'Your Home Assistant box refused that.': 'Home Assistant に拒否されました。',
  'Your Home Assistant box refused the access token. Make a new long-lived access token there and enter it in Settings → Connections → Smart home.':
    'Home Assistant にアクセストークンを拒否されました。そこで新しい長期アクセストークンを作成し、「設定」→「接続」→「スマートホーム」に入力してください。',
  'Your automations': 'あなたのオートメーション',
  today: '今日',
  tomorrow: '明日',
  yesterday: '昨日',
  'Search the web': 'ウェブを検索',
  'Ask Sidekick about this page': 'このページについてSidekickに聞く',
  'Tap a result and I will read it for you.': '結果をタップすると、私が読みます。',
  'Reading this page for your question…': '質問のためにこのページを読んでいます…',
  'This page asks for a check. You can complete it here yourself, or close this window and carry on without the web answer.':
    'このページは確認を求めています。ここでご自身で確認を済ませるか、このウィンドウを閉じてウェブの回答なしで続けてください。',
  'This page asks for a check. Go back and open another result.':
    'このページは確認を求めています。戻って別の結果を開いてください。',
  'Your question about this page': 'このページについての質問',
  'Sidekick reads a page only when you tap this, on your phone.':
    'ここをタップしたときだけ、Sidekickがスマホ上でページを読みます。',
  'There is nothing to open.': '開くものがありません。',
  'There is nothing to read on this page. Open another page.':
    'このページには読むものがありません。別のページを開いてください。',
  'I could not read this page. Try again, or open another.':
    'このページを読めませんでした。もう一度試すか、別のページを開いてください。',
  Back: '戻る',
  Forward: '進む',
  Reload: '再読み込み',
  Loading: '読み込み中',
  'Open in your browser': 'ブラウザで開く',
  'Working hours': '勤務時間',
  'Working hours start': '勤務時間の開始',
  'Working hours end': '勤務時間の終了',
  'Free time in your calendar is looked for within these hours on weekdays.':
    '平日はこの時間内でカレンダーの空き時間を探します。',
  'When your working day starts (24-hour time).': '勤務日の開始時刻（24時間表記）。',
  'When your working day ends (24-hour time).': '勤務日の終了時刻（24時間表記）。',
  'Call from {name}': '{name}さんから着信',
  'Someone is calling': '着信があります',
  'Say who’s calling': '発信者を読み上げる',
  'Says the caller’s name aloud when the phone rings, never during another call.':
    '電話が鳴ったときに発信者の名前を読み上げます。別の通話中は読み上げません。',
  'Picture credit: {credit}. Opens its page': '画像のクレジット: {credit}。ページを開きます',
  'Picture: {title}': '画像: {title}',
  'Pictures in answers': '回答に画像を表示',
  'Show the picture of the Wikipedia article an answer used, with its author and licence (Online lookup on; off saves data).':
    '回答が使った Wikipedia 記事の画像を作者とライセンス付きで表示します（オンライン検索がオンのとき。オフでデータを節約）。',
  'The live camera is off, so I can’t see anything right now. Tap the camera button to take a photo, or switch Seeing on in Context (top right), then ask again.':
    'ライブカメラがオフなので、今は何も見えません。カメラボタンをタップして写真を撮るか、右上の「コンテキスト」で「見る」をオンにして、もう一度聞いてください。',
  'Switch Seeing on in Context (top right) to turn the camera on.':
    'カメラをオンにするには、右上の「コンテキスト」で「見る」をオンにしてください。',
  'Switch Seeing on in Context (top right) so I can see.':
    '私に見えるように、右上の「コンテキスト」で「見る」をオンにしてください。',
  'On iPhone the live camera works while Sidekick is open: switch Seeing on in Context (top right), then ask what it sees or ask it to watch for something. iPhone apps can’t film in the background, so nothing is recorded while it is closed and there is no video; what the camera saw while open is kept as pictures in your memory (not while Off the record). A photo you take is kept if Remember photos is on.':
    'iPhoneでは、Sidekickを開いている間だけライブカメラが使えます。右上の「コンテキスト」で「見る」をオンにして、何が見えるか聞いたり、何かを見張るよう頼んだりしてください。iPhoneのアプリはバックグラウンドで撮影できないため、閉じている間は何も記録されず、動画もありません。開いている間にカメラが見たものは画像としてメモリーに残ります（「オフレコ」の間は残りません）。撮った写真は「写真を覚える」がオンなら保存されます。',
  'This iPhone has too little memory to watch with the camera while I answer. Ask what I see instead, with Seeing on in Context.':
    'このiPhoneはメモリーが少ないため、回答しながらカメラで見張ることができません。代わりに「コンテキスト」の「見る」をオンにして、何が見えるか聞いてください。',
  'I won’t help find where a private person lives, or other private details about someone. I haven’t searched for it.':
    '個人の自宅の場所や、その人のほかの個人情報を探すお手伝いはできません。検索もしていません。',
  'I couldn’t check that search, so I haven’t sent it. Please ask again.':
    'その検索を確認できなかったため、送信していません。もう一度お尋ねください。',
  'That isn’t saved on this phone, and it isn’t something the web would have, so I haven’t searched for it.':
    'この端末には保存されていません。インターネットにあるような情報でもないので、検索していません。',
  'Saved on this phone: “{note}”': 'この端末に保存されています：「{note}」',
  'I won’t search for that.': 'その検索はしません。',
  'For well-known people, I could answer with the Wikipedia download in Settings → Offline knowledge.':
    '有名な人については、設定 → オフラインの知識 で Wikipedia をダウンロードすれば答えられます。',
  '{name} is in your contacts, with no address saved.':
    '{name}さんは連絡先にありますが、住所は保存されていません。',
  'It won’t go back by itself at {time}. Switch it back yourself, or ask me for a reminder.':
    '{time} になっても自動では元に戻りません。自分で戻すか、リマインダーを頼んでください。',
  'Your phone hides what some notifications say from me ({apps}). Open the app to read them.':
    '一部の通知の内容は、スマートフォンの設定により私には見えません（{apps}）。アプリを開いて確認してください。',
  'every day': '毎日',
  'Monday to Friday': '月曜日から金曜日',
  'every month': '毎月',
  'every year': '毎年',
  'every month on day {n}': '毎月{n}日',
  'every week: {day}': '毎週：{day}',
  'first {when}': '初回 {when}',
  'Sends {when}': '送信日時: {when}',
  'Set up this routine?': 'このルーティンを設定しますか？',
  'until {when}': '{when}まで',
  '(or its last day)': '（または月の最終日）',
  'no day or time, so I won’t remind you': '日時がないため、お知らせはしません',
  'This version of Sidekick can’t see your call history.':
    'このバージョンのSidekickは通話履歴を見ることができません。',
  'With notification access, under Settings → Connections → Notifications, I can read out missed-call notifications. Your Phone app has the full list.':
    '通知へのアクセス（設定 → 連携 → 通知）があれば、不在着信の通知を読み上げられます。すべての一覧は電話アプリにあります。',
  'I see no notification from your phone app that answers this. Your Phone app has the full list.':
    'この質問に答えられる電話アプリの通知はありません。すべての一覧は電話アプリにあります。',
  'Your phone app’s notifications show:': '電話アプリの通知の内容:',
  'This version of Sidekick can’t see your call history, so I can’t tell who rang last. Tell me who to call.':
    'このバージョンのSidekickは通話履歴を見られないため、最後に誰からかかってきたかわかりません。誰にかけるか教えてください。',
  'Sidekick can get things wrong. Check anything important.':
    'Sidekickは間違えることがあります。大切なことは確認してください。',
};

export default table;
