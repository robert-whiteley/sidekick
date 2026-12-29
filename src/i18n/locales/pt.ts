/** Portuguese (Brazil). English text → its translation; see ../index.ts. Kept in the order of the English text. */
const table: Record<string, string> = {
  'Here is the picture.': 'Aqui está a imagem.',
  'No alarm is set.': 'Não há nenhum alarme definido.',
  'The download has stalled. Sidekick keeps trying.':
    'O download parou. O Sidekick continua a tentar.',
  'To set one, say the time.': 'Para definir um, diga a hora.',
  'I didn’t do that: nothing was set, sent or changed. Try saying it another way.':
    'Eu não fiz isso: nada foi definido, enviado ou alterado. Tente dizer de outra forma.',
  'Nothing was set, sent or changed.': 'Nada foi definido, enviado ou alterado.',
  'About the answer before:': 'Sobre a resposta anterior:',
  'Correction: your camera’s memory has pictures, and I didn’t look at them for this answer. Ask what the camera saw and I will.':
    'Correção: a memória da câmara tem imagens e não as vi para esta resposta. Pergunta o que a câmara viu e eu vejo.',
  'Correction: I didn’t do that. Nothing was set, sent or changed.':
    'Correção: eu não fiz isso. Nada foi definido, enviado ou alterado.',
  '1. Here, send a backup straight to the new phone with Quick Share, AirDrop or a cable. Sidekick uploads nothing; the file only goes online if you pick an online app.':
    '1. Aqui, envie uma cópia diretamente para o novo telefone com Quick Share, AirDrop ou um cabo. O Sidekick não envia nada para a Internet; o arquivo só passa online se você escolher um app online.',
  '2. On the new phone, install Sidekick and finish its set-up.':
    '2. No novo telefone, instale o Sidekick e conclua a configuração.',
  '3. There, save the received file to Files, use “Restore from a file” below, and type your passphrase. It works between Android and iPhone.':
    '3. Lá, salve o arquivo recebido em Arquivos, use “Restaurar de um arquivo” abaixo e digite sua frase secreta. Funciona entre Android e iPhone.',
  '3. There, share the received file to Sidekick, or use “Restore from a file” below, and type your passphrase. It works between Android and iPhone.':
    '3. Lá, compartilhe o arquivo recebido com o Sidekick, ou use “Restaurar de um arquivo” abaixo, e digite sua frase secreta. Funciona entre Android e iPhone.',
  'A backup is one encrypted file with your chat, memories, people and their voices, facts, notes, reminders, routines, settings, photos and audio. Messages waiting to send are in it too: after a restore each one is a draft, sent only if you tap Send. It needs no account.':
    'Um backup é um único arquivo criptografado com seu chat, memórias, pessoas e suas vozes, fatos, notas, lembretes, rotinas, configurações, fotos e áudio. As mensagens à espera de envio também estão nele: depois de restaurar, cada uma é um rascunho, enviado só se você tocar em Enviar. Não precisa de conta.',
  'The export is not encrypted. Voiceprints, passwords, keys and sign-ins are not in it.':
    'A exportação não é criptografada. Não inclui impressões de voz, senhas, chaves nem logins.',
  'Google Drive backup waits until you set a passphrase. Nothing is uploaded without one.':
    'O backup no Google Drive espera até definires uma frase secreta. Sem ela nada é enviado.',
  'Delete the older backups that are not encrypted?':
    'Eliminar os backups mais antigos sem encriptação?',
  'They are deleted from your Google Drive for good. The app can’t restore them; on a computer they can still be opened and read.':
    'São eliminados do teu Google Drive para sempre. A app não os consegue restaurar; num computador ainda podem ser abertos e lidos.',
  'Deleted from Google Drive.': 'Eliminados do Google Drive.',
  'Not all of them could be deleted. Try again, or delete them in Drive.':
    'Não foi possível eliminar todos. Tenta de novo ou elimina-os no Drive.',
  'A backup needs a passphrase: only encrypted backups go to Google Drive. Until you set one, nothing is uploaded.':
    'Um backup precisa de uma frase secreta: só backups encriptados vão para o Google Drive. Até definires uma, nada é enviado.',
  'Write the passphrase down. If you forget it, nobody can recover it and the backups can’t be opened.':
    'Escreve a frase secreta num lugar seguro. Se a esqueceres, ninguém a consegue recuperar e os backups não podem ser abertos.',
  'Set a passphrase': 'Definir uma frase secreta',
  'Backups from before are still in your Google Drive, not encrypted. They stay there unless you delete them.':
    'Os backups anteriores ainda estão no teu Google Drive, sem encriptação. Ficam lá se não os eliminares.',
  'Delete the older backups': 'Eliminar os backups mais antigos',
  'An encrypted backup of everything, to your Google Drive.':
    'Um backup encriptado de tudo para o teu Google Drive.',
  'Save an encrypted backup to your Google Drive, under a passphrase you choose. Sidekick can only see the backup files it made.':
    'Guarda um backup encriptado no teu Google Drive, com uma frase secreta escolhida por ti. O Sidekick só consegue ver os ficheiros de cópia que ele próprio criou.',
  'Save an encrypted backup to your Google Drive, under a passphrase you choose.':
    'Guarda um backup encriptado no teu Google Drive, com uma frase secreta escolhida por ti.',
  'This was waiting to send when your backup was made. It has not been sent.':
    'Esta mensagem estava à espera de envio quando o backup foi feito. Ela não foi enviada.',
  'A passphrase is set. It is kept in this phone’s secure keystore so backups can be made without typing it; a restore always asks for it.':
    'Há uma frase secreta definida. Ela fica no armazenamento seguro deste telefone para fazer backups sem digitá-la; uma restauração sempre a pede.',
  'AI model': 'Modelo de IA',
  About: 'Sobre',
  'About Sidekick': 'Sobre o Sidekick',
  'About them': 'Sobre a pessoa',
  'About you': 'Sobre você',
  'Add a routine': 'Adicionar uma rotina',
  'Adding calendar events': 'Adicionar eventos à agenda',
  Advanced: 'Avançado',
  'Alarms and timers: Set alarms and timers': 'Alarmes e timers: Definir alarmes e timers',
  'Also save photos I take to the phone’s gallery':
    'Salvar também as fotos que tiro na galeria do telefone',
  'Always allow for this': 'Permitir sempre para isto',
  'Always allowed': 'Sempre permitido',
  'Read without a card each time. Remove one to be asked again.':
    'Lido sem cartão a cada vez. Remova um para voltar a ser perguntado.',
  'Ask again before reading {source}': 'Voltar a perguntar antes de ler {source}',
  'Always keep free for the phone': 'Manter sempre livre para o telefone',
  'Answer calls by voice': 'Atender chamadas por voz',
  'App lock': 'Bloqueio do app',
  'App lock asks again': 'O bloqueio pede de novo',
  'Apps Sidekick can use': 'Apps que o Sidekick pode usar',
  'Ask Sidekick': 'Pergunte ao Sidekick',
  'Ask about it': 'Pergunte sobre isto',
  'Ask about “{subject}”': 'Pergunte sobre “{subject}”',
  'Asked of them': 'O que foi perguntado a eles',
  Assistant: 'Assistente',
  'At least {count} characters; several words are best. Write it down: without it a backup can’t be opened, and nobody can reset it.':
    'Pelo menos {count} caracteres; várias palavras é o melhor. Anote: sem ela não dá para abrir um backup, e ninguém pode redefini-la.',
  'Attach a file': 'Anexar um arquivo',
  'Auto-pause': 'Pausa automática',
  'Back up': 'Fazer backup',
  'Back up to Google Drive now': 'Fazer backup no Google Drive agora',
  Backup: 'Backup',
  'Backup and restore': 'Backup e restauração',
  'Better models': 'Modelos melhores',
  Calendar: 'Agenda',
  'Calendar permission': 'Permissão da agenda',
  'Calendar: Add and change events': 'Agenda: Adicionar e alterar eventos',
  'Calendar: Read my calendar': 'Agenda: Ler minha agenda',
  Camera: 'Câmera',
  'Camera & audio': 'Câmera e áudio',
  'Camera memory': 'Memória da câmera',
  Cancel: 'Cancelar',
  'Change passphrase': 'Alterar a frase secreta',
  'Choose a folder for the backup…': 'Escolha uma pasta para o backup…',
  'Choose a model': 'Escolher um modelo',
  'Choose the backup file…': 'Escolha o arquivo de backup…',
  'Choose which photos': 'Escolher quais fotos',
  'Close camera': 'Fechar a câmera',
  'Close the answer': 'Fechar a resposta',
  'Collecting your data…': 'Reunindo seus dados…',
  Connection: 'Conexão',
  Connections: 'Conexões',
  'Consent mode': 'Modo de consentimento',
  Contacts: 'Contatos',
  'Contacts permission': 'Permissão de contatos',
  'Contacts: Answer about birthdays': 'Contatos: Responder sobre aniversários',
  'Contacts: Save, change and delete contacts (you confirm each one)':
    'Contatos: Salvar, alterar e excluir contatos (você confirma cada um)',
  'Contacts: Look up contacts': 'Contatos: Procurar contatos',
  'Conversation notes': 'Notas de conversa',
  'Delete everything': 'Excluir tudo',
  'Delete location history': 'Excluir o histórico de localização',
  'Delete one source': 'Excluir uma fonte',
  'Delete the last hour': 'Excluir a última hora',
  'Delete the picture model': 'Excluir o modelo de imagens',
  'Delete today': 'Excluir hoje',
  'Describe camera frames': 'Descrever quadros da câmera',
  'Do Not Disturb access': 'Acesso ao Não perturbe',
  Download: 'Baixar',
  'Download the picture model': 'Baixar o modelo de imagens',
  Downloaded: 'Baixado',
  'Downloading from Google Drive…': 'Baixando do Google Drive…',
  Downloads: 'Downloads',
  'Draft text': 'Texto do rascunho',
  'Draw pictures on this phone.': 'Desenha imagens neste telefone.',
  'Driving and walking mode': 'Modo dirigir e caminhar',
  'Email (Gmail): Send emails from Sidekick': 'E-mail (Gmail): Enviar e-mails pelo Sidekick',
  'Encrypting… keep Sidekick open.': 'Criptografando… mantenha o Sidekick aberto.',
  'Exact reminder and routine times': 'Horários exatos de lembretes e rotinas',
  'Export everything': 'Exportar tudo',
  Feedback: 'Feedback',
  'Folders and files': 'Pastas e arquivos',
  Forecast: 'Previsão',
  'Forget my voice': 'Esquecer minha voz',
  'Forget passphrase on this phone': 'Esquecer a frase secreta neste telefone',
  'Frames per question': 'Quadros por pergunta',
  'Frames per second': 'Quadros por segundo',
  'Get quick fixes': 'Receber correções rápidas',
  'Google Drive backup': 'Backup no Google Drive',
  'Google Drive backup: Back up to Google Drive':
    'Backup no Google Drive: Fazer backup no Google Drive',
  'Google Tasks: Sync with Google Tasks': 'Google Tasks: Sincronizar com o Google Tasks',
  'Got it': 'Entendi',
  'Hands-free': 'Mãos livres',
  'Health: Read health data when asked': 'Saúde: Ler dados de saúde quando eu pedir',
  'Home-screen widget': 'Widget da tela inicial',
  'How Sidekick talks, listens and answers.': 'Como o Sidekick fala, ouve e responde.',
  'Image detail': 'Detalhe da imagem',
  'Inputs and outputs': 'Entradas e saídas',
  'Instructions only': 'Somente instruções',
  'Interpreter languages': 'Idiomas do intérprete',
  Keep: 'Manter',
  'Keep camera stills for': 'Manter imagens da câmera por',
  'Keep conversation audio for': 'Manter o áudio das conversas por',
  'Low-power camera': 'Câmera de baixo consumo',
  'Keep filming when the phone is locked': 'Continuar filmando com o telefone bloqueado',
  'Keep memories for': 'Manter memórias por',
  'Keep periods': 'Períodos de retenção',
  'Keep video for': 'Manter vídeo por',
  Language: 'Idioma',
  Languages: 'Idiomas',
  'Offline knowledge': 'Conhecimento offline',
  'Wikipedia, travel guides, a dictionary and places on this phone, for answers without internet.':
    'Wikipédia, guias de viagem, um dicionário e locais neste telefone, para respostas sem internet.',
  'Language packs': 'Pacotes de idiomas',
  'Language packs when travelling': 'Pacotes de idiomas em viagem',
  'Languages Sidekick can speak and hear without internet.':
    'Idiomas que o Sidekick pode falar e entender sem internet.',
  'Languages your iPhone can speak and hear without internet.':
    'Idiomas que o seu iPhone pode falar e entender sem internet.',
  'When you travel': 'Quando você viaja',
  'Large downloads on mobile data': 'Downloads grandes com dados móveis',
  Licences: 'Licenças',
  'Live camera on. Tap to stop.': 'Câmera ao vivo ligada. Toque para parar.',
  'Live conversation notes': 'Notas de conversa ao vivo',
  Location: 'Localização',
  'Looking in Google Drive…': 'Procurando no Google Drive…',
  'Lowest battery for reading': 'Bateria mínima para leitura',
  'Make pictures': 'Criar imagens',
  'Maps and directions: Open directions': 'Mapas e rotas: Abrir rotas',
  'Measure the AI chip again': 'Medir o chip de IA de novo',
  Memory: 'Memória',
  'Messages: Read new messages when asked': 'Mensagens: Ler novas mensagens quando eu pedir',
  'Messages: Read texts and send them directly (when Sidekick is your assistant)':
    'Mensagens: Ler SMS e enviá-los diretamente (quando o Sidekick é seu assistente)',
  'Messages: Reply from Sidekick (through the notification)':
    'Mensagens: Responder pelo Sidekick (pela notificação)',
  'Messages: Write new messages (opens the app ready to send)':
    'Mensagens: Escrever novas mensagens (abre o app pronto para enviar)',
  Microphone: 'Microfone',
  Model: 'Modelo',
  'Modify system settings': 'Modificar configurações do sistema',
  'Move to a new phone': 'Mudar para um novo telefone',
  'Music and media: Control playback': 'Música e mídia: Controlar a reprodução',
  "Music and media: Say what's playing": 'Música e mídia: Dizer o que está tocando',
  'Mute this answer': 'Silenciar esta resposta',
  Name: 'Nome',
  'News feeds': 'Feeds de notícias',
  'Next version': 'Próxima versão',
  'No encrypted backups in Google Drive yet. Backups made before a passphrase was set can’t be restored in the app.':
    'Ainda não há backups criptografados no Google Drive. Backups feitos antes de definir a frase secreta não podem ser restaurados no app.',
  'Not in it: the AI models (they download again), video, sign-ins, the location history and the places you named (a memory still says where it was made), and the folders you picked for Phone search (pick them again after a restore).':
    'Não inclui: os modelos de IA (são baixados de novo), vídeo, logins, o histórico de localização e os lugares que você nomeou (uma memória ainda diz onde foi criada), e as pastas escolhidas para a busca no telefone (escolha-as de novo após restaurar).',
  'Not now': 'Agora não',
  'Not on iPhone yet.': 'Ainda não no iPhone.',
  Note: 'Nota',
  Notes: 'Notas',
  'Notes and recaps': 'Notas e resumos',
  'Notification access': 'Acesso às notificações',
  Notifications: 'Notificações',
  'Notifications: Read notifications when asked': 'Notificações: Ler notificações quando eu pedir',
  'Off the record': 'Confidencial',
  'On this phone': 'Neste telefone',
  'Online lookup': 'Busca online',
  'Open chat': 'Abrir o chat',
  'Opening and checking the backup…': 'Abrindo e verificando o backup…',
  'Other apps: Rides': 'Outros apps: Corridas',
  'Other apps: Search and Waze': 'Outros apps: Busca e Waze',
  Passphrase: 'Frase secreta',
  'Passphrase again': 'Frase secreta de novo',
  'Passphrase of this backup': 'Frase secreta deste backup',
  'Passphrase set. Write it down somewhere safe.':
    'Frase secreta definida. Anote-a em um lugar seguro.',
  'Pause reading': 'Pausar a leitura',
  People: 'Pessoas',
  'Permission to change contacts': 'Permissão para alterar contatos',
  Person: 'Pessoa',
  'Phone assistant': 'Assistente do telefone',
  'Phone calls: Call straight away (no dialler step)':
    'Chamadas: Ligar na hora (sem passar pelo discador)',
  'Phone calls: Who called and missed calls (when Sidekick is your assistant)':
    'Chamadas: Quem ligou e chamadas perdidas (quando o Sidekick é seu assistente)',
  'Phone camera': 'Câmera do telefone',
  'Phone controls: Do Not Disturb': 'Controles do telefone: Não perturbe',
  'Phone controls: Open Wi-Fi, Bluetooth, data and airplane switches':
    'Controles do telefone: Abrir as opções de Wi-Fi, Bluetooth, dados e modo avião',
  'Phone controls: Open apps by name': 'Controles do telefone: Abrir apps pelo nome',
  'Phone controls: Play songs, albums and podcasts by name':
    'Controles do telefone: Tocar músicas, álbuns e podcasts pelo nome',
  'Phone controls: Screen brightness, rotation and timeout':
    'Controles do telefone: Brilho da tela, rotação e tempo limite',
  'Phone controls: Torch': 'Controles do telefone: Lanterna',
  'Phone controls: Volume and ringer': 'Controles do telefone: Volume e toque',
  'Phone features': 'Recursos do telefone',
  'Phone info: Battery, storage and phone status':
    'Informações do telefone: Bateria, armazenamento e estado do telefone',
  'Phone info: Find my phone (rings for 30 s)':
    'Informações do telefone: Encontrar meu telefone (toca por 30 s)',
  'Phone info: Read and copy the clipboard':
    'Informações do telefone: Ler e copiar a área de transferência',
  'Phone info: Screen time per app': 'Informações do telefone: Tempo de tela por app',
  'Phone info: Steps (from the phone’s step counter)':
    'Informações do telefone: Passos (do contador de passos do telefone)',
  'Phone search': 'Busca no telefone',
  Photo: 'Foto',
  'Photo folders': 'Pastas de fotos',
  Photos: 'Fotos',
  'Photos you ask about.': 'Fotos sobre as quais você pergunta.',
  'Photos, folders and files Sidekick may search.':
    'Fotos, pastas e arquivos em que o Sidekick pode buscar.',
  'Pick a part': 'Escolher uma parte',
  'Picked files': 'Arquivos escolhidos',
  'Picked folders': 'Pastas escolhidas',
  'Places where listening pauses': 'Lugares onde a escuta pausa',
  'Previous version': 'Versão anterior',
  Privacy: 'Privacidade',
  'Privacy policy': 'Política de privacidade',
  'Quick Settings tile': 'Bloco das Configurações rápidas',
  'Quick ways to ask': 'Formas rápidas de perguntar',
  'Quiet hours': 'Horário de silêncio',
  'Quiet hours end': 'Fim do horário de silêncio',
  'Quiet hours start': 'Início do horário de silêncio',
  'Read aloud': 'Ler em voz alta',
  'Read back before sending': 'Ler antes de enviar',
  'Read new messages aloud': 'Ler novas mensagens em voz alta',
  'Read photos on battery': 'Ler fotos na bateria',
  Reading: 'Leitura',
  'Recent conversations': 'Conversas recentes',
  Recommended: 'Recomendado',
  'Remember conversations': 'Lembrar conversas',
  'Remember photos': 'Lembrar fotos',
  'Remember where I was': 'Lembrar onde estive',
  Reminders: 'Lembretes',
  'Reminders permission': 'Permissão de lembretes',
  'Remove screenshot': 'Remover a captura de tela',
  'Remove the photo index': 'Remover o índice de fotos',
  'Replace in the app': 'Substituir no app',
  'Replace what is on this phone?': 'Substituir o que está neste telefone?',
  Reset: 'Redefinir',
  Restore: 'Restaurar',
  'Restore from Google Drive': 'Restaurar do Google Drive',
  'Restore from a file': 'Restaurar de um arquivo',
  'Restore this backup': 'Restaurar este backup',
  'Restored {rows} items and {files} files. Restarting Sidekick…':
    '{rows} itens e {files} arquivos restaurados. Reiniciando o Sidekick…',
  'Restored {rows} items and 1 file. Restarting Sidekick…':
    '{rows} itens e 1 arquivo restaurados. Reiniciando o Sidekick…',
  'Restored. Close Sidekick and open it again to see your data.':
    'Restaurado. Feche o Sidekick e abra de novo para ver seus dados.',
  'Restoring replaces the chat, memories, people, notes, reminders and settings Sidekick holds on this phone with the backup. This can’t be undone.':
    'Restaurar substitui o chat, as memórias, as pessoas, as notas, os lembretes e as configurações que o Sidekick guarda neste telefone pelos do backup. Não dá para desfazer.',
  'Restoring replaces what Sidekick holds on this phone with the backup, then restarts Sidekick. Backups from an older version of the app can be restored.':
    'Restaurar substitui o que o Sidekick guarda neste telefone pelo backup e depois reinicia o Sidekick. Backups de uma versão mais antiga do app podem ser restaurados.',
  'Restoring…': 'Restaurando…',
  Retry: 'Tentar de novo',
  Routines: 'Rotinas',
  Save: 'Salvar',
  'Save a backup file': 'Salvar um arquivo de backup',
  'Save sheet': 'Salvar planilha',
  Saved: 'Salvo',
  'Screenshot. Drag a box over the part to ask about.':
    'Captura de tela. Arraste uma caixa sobre a parte que quer perguntar.',
  'Scroll to the latest message': 'Ir para a última mensagem',
  'Search folders I choose': 'Buscar nas pastas que eu escolher',
  'Search my photos': 'Buscar nas minhas fotos',
  Send: 'Enviar',
  'Send a backup to another phone': 'Enviar um backup para outro telefone',
  Sending: 'Envio',
  'Set a passphrase first.': 'Defina uma frase secreta primeiro.',
  'Set passphrase': 'Definir frase secreta',
  Settings: 'Configurações',
  Share: 'Compartilhar',
  'Show conversation': 'Mostrar conversa',
  Sidekick: 'Sidekick',
  'Smart home': 'Casa inteligente',
  'Smart home connection': 'Conexão com a casa inteligente',
  Mail: 'E-mail',
  'Mail connection': 'Ligação de e-mail',
  Sound: 'Som',
  'Speak answers': 'Falar as respostas',
  'Speech speed': 'Velocidade da fala',
  Speed: 'Velocidade',
  'Speed test': 'Teste de velocidade',
  Stop: 'Parar',
  'Stop asking about this': 'Parar de perguntar sobre isto',
  'Stop dictating': 'Parar o ditado',
  'Stop listening by itself when I pause': 'Parar de ouvir sozinho quando eu fizer uma pausa',
  'Spoken answers off. Tap to turn on.': 'Respostas faladas desativadas. Toque para ativar.',
  'Spoken answers on. Tap to mute.': 'Respostas faladas ativadas. Toque para silenciar.',
  'Stop speaking and mute answers': 'Parar de falar e silenciar as respostas',
  'Show the whole answer': 'Mostrar a resposta completa',
  'Stop reading aloud': 'Parar de ler em voz alta',
  Storage: 'Armazenamento',
  'Suggest follow-ups': 'Sugerir continuações',
  'Suggest private facts': 'Sugerir fatos privados',
  'Take photo': 'Tirar foto',
  'Technical options most people never need.': 'Opções técnicas de que quase ninguém precisa.',
  Terms: 'Termos',
  'That passphrase doesn’t open this backup. Check it and try again.':
    'Essa frase secreta não abre este backup. Confira e tente de novo.',
  'The backup file is damaged or incomplete. Nothing was changed.':
    'O arquivo de backup está danificado ou incompleto. Nada foi alterado.',
  'The passphrase was removed from this phone. Earlier backups still need it.':
    'A frase secreta foi removida deste telefone. Os backups anteriores ainda precisam dela.',
  'The phone couldn’t read or write the file. Nothing was changed.':
    'O telefone não conseguiu ler ou gravar o arquivo. Nada foi alterado.',
  'The phone’s apps Sidekick can use for you.':
    'Os apps do telefone que o Sidekick pode usar por você.',
  'The two don’t match yet.': 'As duas ainda não são iguais.',
  'There is not enough free storage on the phone for this.':
    'Não há espaço livre suficiente no telefone para isto.',
  'Things Sidekick does by itself.': 'O que o Sidekick faz sozinho.',
  'This backup was made by a newer Sidekick. Update the app, then restore.':
    'Este backup foi feito por um Sidekick mais novo. Atualize o app e depois restaure.',
  'This file is not a Sidekick backup.': 'Este arquivo não é um backup do Sidekick.',
  'This version of the app can’t do backups yet. Update Sidekick from the store.':
    'Esta versão do app ainda não faz backups. Atualize o Sidekick pela loja.',
  Timeline: 'Linha do tempo',
  'Try again': 'Tentar de novo',
  'Understand other languages around me': 'Entender outros idiomas ao meu redor',
  'Usage access': 'Acesso aos dados de uso',
  'Use this part': 'Usar esta parte',
  'Version, what’s new, privacy policy and feedback.':
    'Versão, novidades, política de privacidade e feedback.',
  'Vibrate on send and listen': 'Vibrar ao enviar e ao ouvir',
  Voice: 'Voz',
  'Voice for answers': 'Voz para as respostas',
  'Voice typing keyboard': 'Teclado de digitação por voz',
  'Wake word': 'Palavra de ativação',
  'What Sidekick did': 'O que o Sidekick fez',
  'What Sidekick remembers about you.': 'O que o Sidekick lembra sobre você.',
  'What is kept, what goes online, and deleting.':
    'O que é guardado, o que vai para a Internet e como excluir.',
  'What the camera and microphone remember.': 'O que a câmera e o microfone lembram.',
  'What this phone can and can’t do.': 'O que este telefone pode e não pode fazer.',
  'What uses space and how long things are kept.':
    'O que ocupa espaço e por quanto tempo as coisas são guardadas.',
  'What was said': 'O que foi dito',
  "What's new": 'Novidades',
  'Where notes go': 'Para onde vão as notas',
  'Where reminders go': 'Para onde vão os lembretes',
  'You choose the folder. Keep the file somewhere other than this phone.':
    'Você escolhe a pasta. Guarde o arquivo em outro lugar além deste telefone.',
  'Your automations: Run my automations by name':
    'Suas automações: Executar minhas automações pelo nome',
  'Your data': 'Seus dados',
  'Your data sources': 'Suas fontes de dados',
  'Your own search server': 'Seu próprio servidor de busca',
  'Ask before using other apps': 'Perguntar antes de usar outros apps',
  'Keep small pictures for': 'Manter as imagens pequenas por',
  'Location permission': 'Permissão de localização',
  'Notifications permission': 'Permissão de notificações',
  'Permission to start calls': 'Permissão para iniciar chamadas',
  'Photos permission': 'Permissão de fotos',
  'Apps Sidekick may read': 'Apps que o Sidekick pode ler',
  'Stop filming': 'Parar de filmar',
  'Delete a stretch of time': 'Apagar um período de tempo',
  '{n} s': '{n} s',
  '{n} min': '{n} min',
  'About {time}': 'Cerca de {time}',
  'Finding it on your phone': 'A procurar no telemóvel',
  Writing: 'A escrever',
  'Looking it up': 'A consultar',
  'Working it out': 'A calcular',
  'Setting it up': 'A configurar',
  'Working on it': 'Em curso',
  'Waiting for its turn': 'À espera da sua vez',
  'Needs you': 'Precisa de ti',
  'Done in {time}': 'Concluído em {time}',
  'Stopped when the app closed': 'Parou quando a app fechou',
  'Could not finish': 'Não foi possível concluir',
  Stopped: 'Parado',
  'A step did not work': 'Um passo não funcionou',
  'Switching to your chat…': 'Mudando para o teu chat…',
  'Finishing a task step, then answering…': 'A terminar um passo da tarefa e depois respondo…',
  'Run again': 'Executar de novo',
  Done: 'Concluído',
  Failed: 'Falhou',
  Running: 'A decorrer',
  Tasks: 'Tarefas',
  'Nothing running. Ask for something with several steps and it runs here.':
    'Nada em curso. Pede algo com vários passos e corre aqui.',
  'Notify me about tasks': 'Avisar-me sobre tarefas',
  'Tasks, {n} open': 'Tarefas, {n} abertas',
  'Draft ready': 'Rascunho pronto',
  'Could be downloaded': 'Pode ser transferido',
  'Voice chat': 'Chat de voz',
  'Stop voice chat': 'Parar o chat de voz',
  'Voice chat: listening': 'Chat de voz: a ouvir',
  Mute: 'Silenciar',
  Unmute: 'Ativar som',
  'Voice chat: muted': 'Chat de voz: silenciado',
  'Voice chat: speaking': 'Chat de voz: a falar',
  'Voice chat: thinking': 'Chat de voz: a pensar',
  'Talk back and forth: I listen, answer out loud and listen again':
    'Falar à vez: ouço, respondo em voz alta e volto a ouvir',
  'Opens the camera full screen to take one photo': 'Abre a câmara em ecrã inteiro para uma foto',
  Context: 'Contexto',
  'Context: hearing on, seeing off': 'Contexto: audição ligada, visão desligada',
  'Context: hearing off, seeing on': 'Contexto: audição desligada, visão ligada',
  'Context: hearing on, seeing on': 'Contexto: audição ligada, visão ligada',
  'Context: hearing off, seeing off': 'Contexto: audição desligada, visão desligada',
  'Context: seeing on': 'Contexto: visão ligada',
  'Context: seeing off': 'Contexto: visão desligada',
  'Context is how Sidekick understands what is going on around you.':
    'O contexto é como o Sidekick percebe o que se passa à tua volta.',
  Hearing: 'Audição',
  'Listens for your wake word and remembers what is said around you.':
    'Ouve a tua palavra de ativação e lembra-se do que é dito à tua volta.',
  Seeing: 'Visão',
  'Looks through the camera and remembers what it sees.': 'Olha pela câmara e lembra-se do que vê.',
  'All of it stays on this phone. Nothing is uploaded.':
    'Tudo fica neste telemóvel. Nada é enviado.',
  'Seeing is on: I keep looking through the camera and remember what I see, until you switch it off in Context. The camera at the bottom takes just one photo.':
    'A visão está ligada: continuo a olhar pela câmara e lembro-me do que vejo, até a desligares em Contexto. A câmara em baixo tira só uma foto.',
  More: 'Mais',
  'Live captions': 'Legendas em direto',
  'What Sidekick remembers: you, people, notes, timeline.':
    'Do que o Sidekick se lembra: tu, pessoas, notas, cronologia.',
  'Subtitles of speech or phone sound on screen, right now. Not saved like Context.':
    'Legendas no ecrã da fala ou do som do telemóvel, agora mesmo. Não são guardadas como o contexto.',
  'Nothing in this chat is saved while it is on':
    'Enquanto estiver ligado, nada deste chat é guardado',
  'A recording is still being saved': 'Uma gravação ainda está sendo salva',
  'Ask off the record': 'Perguntar fora do registro',
  Close: 'Fechar',
  'Go offline': 'Ficar offline',
  'Handing this to a task, about {time}.': 'Estou passando isso para uma tarefa, cerca de {time}.',
  Leave: 'Sair',
  'Leave off the record?': 'Sair do modo fora do registro?',
  'Leave voice chat?': 'Sair do chat de voz?',
  'Off the record · {time}': 'Fora do registro · {time}',
  'Off the record. Nothing here is saved.': 'Fora do registro. Nada aqui é salvo.',
  'Off the record: not saved, and gone when you leave':
    'Fora do registro: nada é salvo e tudo some quando você sai',
  'Online tasks are still running. Go offline and stop them?':
    'Ainda há tarefas online em andamento. Ficar offline e pará-las?',
  'Opens the photos full screen': 'Abre as fotos em tela cheia',
  'Opens the task': 'Abre a tarefa',
  'Photo {n} of {total}': 'Foto {n} de {total}',
  'Something is still running here. Leaving ends this chat and nothing from it is kept.':
    'Ainda há algo em andamento aqui. Sair encerra este chat e nada dele é guardado.',
  Task: 'Tarefa',
  'Task: {name}': 'Tarefa: {name}',
  'The answer being given will stop.': 'A resposta em andamento será interrompida.',
  'Turn off': 'Desligar',
  'Turning Context off now can cut it short. Turn it off anyway?':
    'Desligar o Contexto agora pode cortar a gravação. Desligar mesmo assim?',
  '{n} photos': '{n} fotos',
  'Delete this moment': 'Excluir este momento',
  'Not this one': 'Não este',
  Brightness: 'Brilho',
  'Choose from the gallery': 'Escolher da galeria',
  'Flash off': 'Flash desligado',
  'Flash on': 'Flash ligado',
  'Flash when it is dark': 'Flash com pouca luz',
  'Grid lines': 'Grelha',
  Light: 'Lanterna',
  'Photo mode': 'Modo foto',
  'Recording {time}': 'A gravar {time}',
  Retake: 'Repetir',
  'Self-timer off': 'Temporizador desligado',
  'Self-timer {n} seconds': 'Temporizador de {n} segundos',
  'Start filming': 'Começar a gravar',
  'Telephoto camera': 'Teleobjetiva',
  'The photo waits for you to use it or retake it. Hold to save it to memory with a voice note instead.':
    'A foto espera que a use ou a repita. Mantenha premido para a guardar na memória com uma nota de voz.',
  'The photo you took': 'A foto tirada',
  'Use photo': 'Usar foto',
  'Use the back camera': 'Usar a câmara traseira',
  'Use the front camera': 'Usar a câmara frontal',
  Video: 'Vídeo',
  'Video mode': 'Modo vídeo',
  'Wide camera': 'Câmara ultra grande angular',
  'Zoom {zoom}': 'Zoom {zoom}',
  'Drag a box over the part you want to ask about.':
    'Arraste uma caixa sobre a parte que quer perguntar.',
  'Let Sidekick read the text on your screen?': 'Permitir que o Sidekick leia o texto do seu ecrã?',
  'Sidekick uses Android’s Accessibility service to read the text shown on your screen, including text from other apps, such as messages, web pages and emails, when you ask it a question like “what’s on my screen?” or “summarise this”. It does this only when you ask. It does not tap, type or change anything in other apps, and it does not take screenshots with this service.':
    'O Sidekick usa o serviço de acessibilidade do Android para ler o texto mostrado no ecrã, incluindo o de outras aplicações, como mensagens, páginas web e e-mails, quando lhe faz uma pergunta como «o que está no meu ecrã?» ou «resume isto». Só o faz quando você pede. Não toca, não escreve nem altera nada noutras aplicações, e este serviço não tira capturas de ecrã.',
  'The text is read and answered on your phone by Sidekick’s on-device model. It is not sent to us or to anyone else, and Sidekick has no servers. It is kept only until you close the answer (up to 2 hours for “recent screens”; you can clear it any time). Some apps hide their text from every app that is not a screen reader; Sidekick will not see that. You can exclude apps in Settings, and switch this off any time in Android’s Accessibility settings.':
    'O texto é lido e respondido no seu telefone pelo modelo do Sidekick. Não é enviado para nós nem para mais ninguém, e o Sidekick não tem servidores. Só é guardado até fechar a resposta (até 2 horas para «ecrãs recentes»; pode apagá-lo quando quiser). Algumas aplicações escondem o texto de qualquer aplicação que não seja um leitor de ecrã; o Sidekick não o verá. Pode excluir aplicações nas Definições e desativar isto quando quiser nas definições de acessibilidade do Android.',
  'This is not an accessibility tool. Android will warn that the service can “see what’s on your screen”. That is correct: it can see it, and this is the only way Sidekick uses that access.':
    'Isto não é uma ferramenta de acessibilidade. O Android avisará que o serviço pode «ver o que está no seu ecrã». É verdade: pode ver, e esta é a única forma como o Sidekick usa esse acesso.',
  'Agree and continue': 'Aceitar e continuar',
  'Let Sidekick remember what you see on screen?':
    'Permitir que o Sidekick se lembre do que vê no ecrã?',
  'Sidekick can also remember the text you see in apps, so you can search it later (“what did Sam say about the book?”). While this is on, it reads the text of each screen you look at, not only when you ask. It keeps it on this phone, encrypted, for 7 days (you choose), skips password fields and the apps you exclude, and deletes it when you tell it to.':
    'O Sidekick também pode lembrar-se do texto que vê nas aplicações, para o poder procurar mais tarde («o que disse o Sam sobre o livro?»). Enquanto estiver ativado, lê o texto de cada ecrã que vê, não só quando pergunta. Guarda-o neste telefone, cifrado, durante 7 dias (você escolhe), ignora os campos de palavra-passe e as aplicações que excluir, e apaga-o quando lhe disser.',
  'It is not included in backups or in Export everything unless you turn that on. Nothing is sent anywhere. This is off until you agree below.':
    'Não é incluído nas cópias de segurança nem em «Exportar tudo», a menos que o ative. Nada é enviado para lado nenhum. Está desativado até aceitar abaixo.',
  'Turn it on in Android': 'Ative no Android',
  'Android opens its Accessibility settings. Find Sidekick (under Downloaded apps or Installed apps), turn it on and confirm. Android will warn you; that is the warning explained on the last screen.':
    'O Android abre as suas definições de acessibilidade. Encontre o Sidekick (em «Aplicações transferidas» ou «Aplicações instaladas»), ative-o e confirme. O Android vai avisá-lo; é o aviso explicado no ecrã anterior.',
  'Open Android settings': 'Abrir as definições do Android',
  'Reading {n} of {m}': 'A ler {n} de {m}',
  'Back a bit': 'Um pouco atrás',
  'Resume reading aloud': 'Retomar a leitura em voz alta',
  'Pause reading aloud': 'Pausar a leitura em voz alta',
  'Skip ahead': 'Avançar',
  'Remember this': 'Lembrar disto',
  Erase: 'Apagar',
  'There is no photo to erase from. Ask Sidekick about a photo, then tap “Brush over it”.':
    'Não há nenhuma foto para apagar objetos. Pergunte ao Sidekick sobre uma foto e toque em «Brush over it».',
  '1 day': '1 dia',
  '1 download takes about {size} on this phone. {free} is free.':
    '1 download ocupa cerca de {size} neste celular. {free} estão livres.',
  '1 memory': '1 lembrança',
  '1 screen kept.': '1 tela guardada.',
  'A note needs some words.': 'Uma nota precisa de algumas palavras.',
  'A one-time download of {size}; you can leave the app while it runs.':
    'Um download único de {size}; você pode sair do app enquanto ele roda.',
  'About 1 minute left': 'Falta cerca de 1 minuto',
  'About {h} h {m} min left': 'Faltam cerca de {h} h {m} min',
  'About {n} minutes left': 'Faltam cerca de {n} minutos',
  'Action items are offered as follow-ups in Memory › To-dos; nothing is used until you approve it.':
    'Os itens de ação são oferecidos como acompanhamentos em Memória › Tarefas; nada é usado até você aprovar.',
  Add: 'Adicionar',
  'Add Documents': 'Adicionar Documentos',
  'Add Quick Settings tile': 'Adicionar o bloco às Configurações rápidas',
  'Add a time for this reminder first.': 'Primeiro adicione um horário para este lembrete.',
  'Add an app (package name)': 'Adicionar um app (nome do pacote)',
  'Add another folder': 'Adicionar outra pasta',
  'Add another photo folder': 'Adicionar outra pasta de fotos',
  'Add camera photos': 'Adicionar fotos da câmera',
  'Add feed': 'Adicionar feed',
  'Add files': 'Adicionar arquivos',
  'Add files from Downloads': 'Adicionar arquivos de Downloads',
  'Add home-screen widget': 'Adicionar widget à tela inicial',
  'Add one in Settings › Accessibility › Spoken Content › Voices.':
    'Adicione uma em Ajustes › Acessibilidade › Conteúdo Falado › Vozes.',
  'Add screenshots': 'Adicionar capturas de tela',
  'Address of your Home Assistant box': 'Endereço da sua caixa Home Assistant',
  'Adds this routine': 'Adiciona esta rotina',
  'Agree and download ({size} GB)': 'Concordar e baixar ({size} GB)',
  'Agreed to notes: what they say is remembered.':
    'Concordou com as notas: o que a pessoa diz é lembrado.',
  Allow: 'Permitir',
  'Allow exact reminder times': 'Permitir horários exatos de lembretes',
  'Allow location': 'Permitir a localização',
  'Allow only some photos': 'Permitir só algumas fotos',
  'Allow the rest': 'Permitir o resto',
  'Allow ticked': 'Permitir as marcadas',
  'Allow {name}': 'Permitir {name}',
  'Allow “Sidekick memory” in the phone’s settings':
    'Permitir “Memória do Sidekick” nos ajustes do celular',
  Allowed: 'Permitido',
  'An assistant that sees and hears what you do, remembers it, and answers questions about it.':
    'Um assistente que vê e ouve o que você faz, lembra e responde a perguntas sobre isso.',
  'An assistant you ask by voice or text. Show it a photo or tell it something, and it remembers and answers questions about it.':
    'Um assistente a quem você pergunta por voz ou texto. Mostre uma foto ou conte algo, e ele lembra e responde a perguntas.',
  'Anything to remember about {name}': 'Algo para lembrar sobre {name}',
  'Apple Home is blocked for Sidekick: allow it under Settings → Privacy & Security → HomeKit.':
    'O Apple Casa está bloqueado para o Sidekick: permita em Ajustes → Privacidade e Segurança → HomeKit.',
  'Apple Home: the first time you ask, iPhone asks whether Sidekick may use your home. Commands go from this iPhone to your accessories through Apple Home and nowhere else.':
    'Apple Casa: na primeira vez, o iPhone pergunta se o Sidekick pode usar sua casa. Os comandos vão deste iPhone para seus acessórios pelo Apple Casa e para nenhum outro lugar.',
  Approve: 'Aprovar',
  'Apps that are never read': 'Apps que nunca são lidos',
  'Ask Sidekick to draw something and it makes the picture on this phone.':
    'Peça ao Sidekick para desenhar algo e ele cria a imagem neste celular.',
  'Ask about this': 'Perguntar sobre isto',
  'Ask about, summarise or translate what is on your screen, from the tile, widget or voice':
    'Pergunte sobre, resuma ou traduza o que está na tela, pelo bloco, widget ou voz',
  'Ask “what’s on my screen?”, “summarise this” or “translate this”, pull out dates, addresses and tracking numbers, have a reply drafted, or hear a page read aloud, from the Read my screen tile, the widget or by voice, without making Sidekick your phone’s assistant. It only reads: it never taps, types or changes anything in other apps, takes no screenshots, and nothing leaves your phone.':
    'Pergunte “o que há na minha tela?”, “resuma isto” ou “traduza isto”, extraia datas, endereços e códigos de rastreio, peça um rascunho de resposta ou ouça uma página em voz alta, pelo bloco Ler minha tela, pelo widget ou por voz, sem tornar o Sidekick o assistente do celular. Ele só lê: nunca toca, digita ou altera nada em outros apps, não faz capturas de tela e nada sai do seu celular.',
  'Audio no longer kept': 'Áudio não mais guardado',
  Available: 'Disponível',
  'Back 5 seconds': 'Voltar 5 segundos',
  'Back to moment': 'Voltar ao momento',
  'Back up now': 'Fazer backup agora',
  'Backed up to Google Drive.': 'Backup feito no Google Drive.',
  'Backing up…': 'Fazendo backup…',
  'Backup failed; see the chat.': 'O backup falhou; veja o chat.',
  'Being tracked': 'Em acompanhamento',
  'Brush over what to remove, a little wider than it, then tap Erase.':
    'Passe o pincel sobre o que quer remover, um pouco mais largo, e toque em Apagar.',
  'By downloading you agree to the terms below.': 'Ao baixar, você concorda com os termos abaixo.',
  'Calendar permission was not given.': 'A permissão do calendário não foi concedida.',
  'Captions could not start.': 'Não foi possível iniciar as legendas.',
  'Checking…': 'Verificando…',
  'Choose a folder for the export…': 'Escolha uma pasta para a exportação…',
  'Choose a screenshot': 'Escolher uma captura de tela',
  'Choose in the screen that opened, then come back.': 'Escolha na tela que abriu e depois volte.',
  'Close captions': 'Fechar legendas',
  'Close this tip': 'Fechar esta dica',
  'Connected. Smart home is on.': 'Conectado. A casa inteligente está ativada.',
  'Contacts permission was not given.': 'A permissão dos contatos não foi concedida.',
  'Contrast: high': 'Contraste: alto',
  'Contrast: normal': 'Contraste: normal',
  'Couldn’t keep that.': 'Não foi possível guardar isso.',
  'Couldn’t open settings.': 'Não foi possível abrir os ajustes.',
  'Couldn’t open the calendar.': 'Não foi possível abrir o calendário.',
  'Couldn’t open the photo.': 'Não foi possível abrir a foto.',
  'Couldn’t open the picker.': 'Não foi possível abrir o seletor.',
  'Couldn’t read that time': 'Não foi possível ler esse horário',
  Delete: 'Excluir',
  'Delete all': 'Excluir tudo',
  'Delete all screen memories': 'Excluir todas as lembranças de tela',
  'Delete all screen memories?': 'Excluir todas as lembranças de tela?',
  'Delete memory': 'Excluir lembrança',
  'Delete this note': 'Excluir esta nota',
  'Delete this place?': 'Excluir este lugar?',
  'Delete this row': 'Excluir esta linha',
  'Delete {name}': 'Excluir {name}',
  'Delete {name} and everything they said': 'Excluir {name} e tudo o que a pessoa disse',
  'Delete {name}?': 'Excluir {name}?',
  Dismiss: 'Dispensar',
  'Done speaking': 'Terminei de falar',
  'Done: if it isn’t right, undo or brush a bit wider.':
    'Pronto: se não ficou bom, desfaça ou passe o pincel um pouco mais largo.',
  'Download now': 'Baixar agora',
  'Download progress': 'Progresso do download',
  'Download {size} now on mobile data, or wait for Wi-Fi?':
    'Baixar {size} agora com dados móveis ou esperar o Wi-Fi?',
  'Downloading the picture model': 'Baixando o modelo de imagens',
  'Downloading {name}': 'Baixando {name}',
  'Due {when}': 'Vence {when}',
  'Each chip is timed on your next question.': 'Cada chip é medido na sua próxima pergunta.',
  Edit: 'Editar',
  Email: 'E-mail',
  'English ⇄ {name}': 'Inglês ⇄ {name}',
  'Erase more': 'Apagar mais',
  'Every weekday at 8am brief me': 'Todo dia útil às 8h faça um resumo para mim',
  'Everything Sidekick did for you, newest first. Nothing is kept here while you are off the record.':
    'Tudo o que o Sidekick fez por você, do mais recente ao mais antigo. Nada é guardado aqui no modo confidencial.',
  'Everything works with no internet, even in airplane mode. Only web search goes online, and only if you turn it on.':
    'Tudo funciona sem internet, até no modo avião. Só a busca na web usa a internet, e apenas se você ativar.',
  'Export everything first': 'Exportar tudo primeiro',
  '1 file could not be read and is not in it.': '1 arquivo não pôde ser lido e não está incluído.',
  '{n} files could not be read and are not in it.':
    '{n} arquivos não puderam ser lidos e não estão incluídos.',
  'Export stopped. Nothing was saved.': 'Exportação interrompida. Nada foi salvo.',
  'There is not enough free storage for the export, so nothing was saved. Free some space or pick another folder, then try again.':
    'Não há espaço livre suficiente para a exportação, então nada foi salvo. Libere espaço ou escolha outra pasta e tente de novo.',
  'The export could not be written, so nothing was saved. Try again, or pick another folder.':
    'Não foi possível gravar a exportação, então nada foi salvo. Tente de novo ou escolha outra pasta.',
  'Stopping the export…': 'Interrompendo a exportação…',
  'Exporting: {done} of {total} files.': 'Exportando: {done} de {total} arquivos.',
  'Keep Sidekick open until it is done: in the background the phone may pause or end the export.':
    'Mantenha o Sidekick aberto até terminar: em segundo plano, o telefone pode pausar ou encerrar a exportação.',
  'Stop the export': 'Interromper a exportação',
  'The last export was cut off because Sidekick was closed. Export again. If its folder has a file that ends in “.part”, delete that file.':
    'A última exportação foi interrompida porque o Sidekick foi fechado. Exporte de novo. Se houver na pasta um arquivo que termina em “.part”, apague-o.',
  'Stopped. Nothing was changed.': 'Interrompido. Nada foi alterado.',
  'Saving the backup in the folder…': 'Salvando o backup na pasta…',
  'Exported {n} files to “{folder}”.': '{n} arquivos exportados para “{folder}”.',
  'Exported 1 file to “{folder}”.': '1 arquivo exportado para “{folder}”.',
  'Filling it in…': 'Preenchendo…',
  'Find Sidekick under Downloaded apps or Installed apps and switch it on. If the switch is greyed out because Sidekick was installed from a file, open Sidekick’s App info, tap the three dots and choose Allow restricted settings, then try again.':
    'Encontre o Sidekick em Apps baixados ou Apps instalados e ative. Se o interruptor estiver cinza porque o Sidekick foi instalado de um arquivo, abra as informações do app Sidekick, toque nos três pontos, escolha Permitir configurações restritas e tente de novo.',
  'Follow-ups': 'Acompanhamentos',
  'Forward 5 seconds': 'Avançar 5 segundos',
  'Full screen': 'Tela cheia',
  'Get voice': 'Obter voz',
  'Getting Sidekick ready': 'Preparando o Sidekick',
  'Getting {name} speech ({mb} MB)': 'Obtendo a fala de {name} ({mb} MB)',
  'Has not agreed to notes. With consent mode on, what they say is not kept.':
    'Não concordou com as notas. Com o modo de consentimento ativado, o que a pessoa diz não é guardado.',
  Hide: 'Ocultar',
  'High contrast, off': 'Contraste alto, desativado',
  'High contrast, on': 'Contraste alto, ativado',
  'How Sidekick works': 'Como o Sidekick funciona',
  'If one of these is a person, rename them and they go back in the list.':
    'Se uma delas for uma pessoa, renomeie e ela volta para a lista.',
  'Include in backups and Export everything': 'Incluir nos backups e em Exportar tudo',
  'Is this {name}?': 'É {name}?',
  'It is switched on.': 'Está ativado.',
  "It's a small AI that runs on your phone, so it isn't an expert on deep specifics and can get things wrong. Check anything important.":
    'É uma IA pequena que roda no seu celular, então não é especialista em detalhes profundos e pode errar. Confira tudo o que for importante.',
  'Its limits': 'Seus limites',
  'Just freed {size} of old media.': 'Acabaram de ser liberados {size} de mídia antiga.',
  'Keep less so it fits': 'Guardar menos para caber',
  'Keep screen memories for': 'Guardar lembranças de tela por',
  'Keep these captions as a note': 'Guardar estas legendas como nota',
  'Kept in Notes': 'Guardado em Notas',
  'Kept in Sidekick since {when}; edit it, delete it or send it to a notes app.':
    'Guardada no Sidekick desde {when}; edite, exclua ou envie para um app de notas.',
  'Keyboard settings': 'Ajustes do teclado',
  Kind: 'Tipo',
  'Language packs use {size} on this phone. {free} free.':
    'Os pacotes de idiomas ocupam {size} neste celular. {free} livres.',
  'Larger text': 'Texto maior',
  'Last backup: {when}.': 'Último backup: {when}.',
  'Last heard {when}.': 'Ouvido pela última vez em {when}.',
  'Less than a minute left': 'Falta menos de um minuto',
  'Listening back…': 'Ouvindo de volta…',
  'Listening…': 'Ouvindo…',
  'Load more': 'Carregar mais',
  'Location isn’t allowed for Sidekick yet.':
    'A localização ainda não é permitida para o Sidekick.',
  'Location unknown. Allow location for Sidekick, start listening, then try again.':
    'Localização desconhecida. Permita a localização ao Sidekick, comece a ouvir e tente de novo.',
  'Long-lived access token': 'Token de acesso de longa duração',
  'Long-press the home screen, tap Widgets and pick Sidekick.':
    'Pressione e segure a tela inicial, toque em Widgets e escolha Sidekick.',
  'Make Sidekick the phone’s assistant': 'Tornar o Sidekick o assistente do celular',
  'Make the token in Home Assistant: your profile, Security, Long-lived access tokens. The address and token are kept in this phone’s secure keystore and are not in exports or backups.':
    'Crie o token no Home Assistant: seu perfil, Segurança, Tokens de acesso de longa duração. O endereço e o token ficam no armazenamento seguro de chaves deste celular e não entram em exportações nem backups.',
  'Memories ({n})': 'Lembranças ({n})',
  'Messages and notifications': 'Mensagens e notificações',
  'Music and video': 'Música e vídeo',
  'Name, e.g. Work': 'Nome, p. ex. Trabalho',
  'Named automatically (they said their name).': 'Nomeada automaticamente (a pessoa disse o nome).',
  'Needs a full https:// address.': 'Precisa de um endereço https:// completo.',
  'Needs a full https:// address; not used.':
    'Precisa de um endereço https:// completo; não está em uso.',
  'Needs: {needs}': 'Precisa de: {needs}',
  'Never read, and never remembered. Starts with password managers, banks and payment, and health apps; remove any you want, add more by package name.':
    'Nunca lidos e nunca lembrados. Começa com gerenciadores de senhas, bancos e pagamentos, e apps de saúde; remova os que quiser e adicione mais pelo nome do pacote.',
  'New name for {name}': 'Novo nome para {name}',
  'New note': 'Nova nota',
  'New routine': 'Nova rotina',
  'News feed address': 'Endereço do feed de notícias',
  No: 'Não',
  'No account, no cloud. Nothing you say, show or type is sent to anyone.':
    'Sem conta, sem nuvem. Nada do que você diz, mostra ou digita é enviado a ninguém.',
  'No apps yet.': 'Ainda não há apps.',
  'No facts saved yet.': 'Ainda não há fatos guardados.',
  'No follow-ups yet.': 'Ainda não há acompanhamentos.',
  'No notes with those words.': 'Nenhuma nota com essas palavras.',
  'No notes yet.': 'Ainda não há notas.',
  'No saved photos yet. Photos you ask about are kept here.':
    'Ainda não há fotos guardadas. As fotos sobre as quais você pergunta ficam aqui.',
  'No time': 'Sem horário',
  'No voices yet. They appear as Sidekick hears people.':
    'Ainda não há vozes. Elas aparecem quando o Sidekick ouve pessoas.',
  'None yet.': 'Nenhuma ainda.',
  'Not allowed. The phone will not ask again: open its settings to allow it.':
    'Não permitido. O celular não vai perguntar de novo: abra os ajustes para permitir.',
  'Not allowed. You can allow it later in Settings → Connections, or when you ask for it.':
    'Não permitido. Você pode permitir depois em Configurações → Conexões, ou quando pedir.',
  'Not available in this version of Sidekick.': 'Não disponível nesta versão do Sidekick.',
  'Not available on this phone': 'Não disponível neste celular',
  'Not backed up yet.': 'Ainda sem backup.',
  'Not found.': 'Não encontrado.',
  'Not tracked yet': 'Ainda não acompanhado',
  'Notes you write here or ask Sidekick to keep.':
    'Notas que você escreve aqui ou pede ao Sidekick para guardar.',
  'Nothing kept yet. Share something to Sidekick from any app, or use a button above.':
    'Nada guardado ainda. Compartilhe algo com o Sidekick de qualquer app ou use um botão acima.',
  'Nothing kept.': 'Nada guardado.',
  'Nothing remembered yet.': 'Nada lembrado ainda.',
  'Nothing remembered yet. What Sidekick sees, hears or is told to remember shows up here, by day.':
    'Nada lembrado ainda. O que o Sidekick vê, ouve ou deve lembrar aparece aqui, por dia.',
  'Nothing to allow: it opens your email app.': 'Nada a permitir: abre seu app de e-mail.',
  'Nothing to allow: it opens your music app.': 'Nada a permitir: abre seu app de música.',
  'Nothing to allow: the phone starts the call after you confirm.':
    'Nada a permitir: o celular inicia a chamada depois que você confirma.',
  'Nothing yet. Ask Sidekick to add an event or set an alarm and it shows here.':
    'Nada ainda. Peça ao Sidekick para adicionar um evento ou definir um alarme e aparece aqui.',
  'Nothing yet. When you say e.g. “{name}, can you send the report by Friday?” it shows here.':
    'Nada ainda. Quando você diz, por exemplo, “{name}, pode enviar o relatório até sexta?”, aparece aqui.',
  'Notifications are off for Sidekick, so results show only in the chat.':
    'As notificações estão desativadas para o Sidekick, então os resultados aparecem só no chat.',
  'Notifications are off for Sidekick, so this reminder will not alert you.':
    'As notificações estão desativadas para o Sidekick, então este lembrete não vai te avisar.',
  OK: 'OK',
  'Off by default, with its own agreement. When on, Sidekick keeps the text of what you look at, encrypted on this phone, so you can ask “what was that article I read about …?” or “what was that number?”. Passwords, codes and card numbers are never kept.':
    'Desativado por padrão, com um acordo próprio. Quando ativado, o Sidekick guarda o texto do que você olha, criptografado neste celular, para você perguntar “qual era aquele artigo que li sobre …?” ou “qual era aquele número?”. Senhas, códigos e números de cartão nunca são guardados.',
  'Off the record: shown here only, and can’t be kept.':
    'Confidencial: mostrado só aqui e não pode ser guardado.',
  'Off. Nothing is read.': 'Desativado. Nada é lido.',
  'Off: screen memories stay on this phone only. On: they go into Drive backups and exports like everything else.':
    'Desativado: as lembranças de tela ficam só neste celular. Ativado: vão para backups do Drive e exportações como todo o resto.',
  'Off: turn on “Back up to Google Drive” in Connections.':
    'Desativado: ative “Backup no Google Drive” em Conexões.',
  'Offline knowledge uses {size} on this phone. {free} free.':
    'O conhecimento offline ocupa {size} neste celular. {free} livres.',
  'Offline packs are not on the iPhone yet.': 'Os pacotes offline ainda não estão no iPhone.',
  'On iPhone the speakers can’t be told apart, and captions stop when you leave this screen.':
    'No iPhone os falantes não são distinguidos, e as legendas param quando você sai desta tela.',
  'On iPhone: {list}': 'No iPhone: {list}',
  'On. Sidekick reads the text on your screen only when you ask.':
    'Ativado. O Sidekick lê o texto da tela só quando você pede.',
  'Only kept facts are used in answers.': 'Só os fatos guardados são usados nas respostas.',
  Open: 'Abrir',
  'Open Android’s Accessibility settings': 'Abrir os ajustes de acessibilidade do Android',
  'Open full screen': 'Abrir em tela cheia',
  'Open in {app}': 'Abrir em {app}',
  'Open notes': 'Abrir notas',
  'Open phone settings': 'Abrir os ajustes do celular',
  'Open settings': 'Abrir ajustes',
  'Open storage settings': 'Abrir os ajustes de armazenamento',
  'Opens a draft in your email app, with only the app version and phone model added.':
    'Abre um rascunho no seu app de e-mail, com apenas a versão do app e o modelo do celular adicionados.',
  'Opens it in its app': 'Abre no app correspondente',
  'Opens the choices': 'Abre as opções',
  'Optional files that let Sidekick look things up without the internet, and quickly with it. Nothing is downloaded until you tap Download. They are used only on this phone.':
    'Arquivos opcionais que permitem ao Sidekick consultar coisas sem internet, e mais rápido com ela. Nada é baixado até você tocar em Baixar. Eles só são usados neste celular.',
  'Otherwise Android may deliver reminders late.':
    'Caso contrário, o Android pode entregar os lembretes com atraso.',
  'Paste the token': 'Cole o token',
  'Paste what I copied': 'Colar o que copiei',
  Pause: 'Pausar',
  'Pause 1 hour': 'Pausar por 1 hora',
  'Pause 15 minutes': 'Pausar por 15 minutos',
  'Pause listening here': 'Pausar a escuta aqui',
  'Paused. Nothing is read until you resume.': 'Em pausa. Nada é lido até você retomar.',
  'Phone assistant settings': 'Ajustes do assistente do celular',
  'Phone calls': 'Chamadas',
  'Photo no longer kept': 'Foto não mais guardada',
  'Photo. Drag over what to remove.': 'Foto. Arraste sobre o que quer remover.',
  'Pick a picture or a screenshot.': 'Escolha uma imagem ou uma captura de tela.',
  Play: 'Reproduzir',
  'Play the recording': 'Reproduzir a gravação',
  'Press and hold any setting to ask about it.':
    'Pressione e segure qualquer ajuste para perguntar sobre ele.',
  'Pull down Quick Settings, tap the pencil and drag “Ask Sidekick” in.':
    'Abra as Configurações rápidas, toque no lápis e arraste “Perguntar ao Sidekick”.',
  'Read the screen text': 'Ler o texto da tela',
  'Read them again now': 'Ler novamente agora',
  'Reading calendar': 'Lendo o calendário',
  'Reading contacts': 'Lendo os contatos',
  'Reading the clipboard is off. Turn it on in Settings, Connections.':
    'A leitura da área de transferência está desativada. Ative em Configurações, Conexões.',
  'Recommended for this phone: {model}': 'Recomendado para este celular: {model}',
  Reject: 'Rejeitar',
  'Remember what I see on screen': 'Lembrar o que vejo na tela',
  "Remembering what you saw and heard, reminders, drafting messages and emails, and telling you about what's in front of you.":
    'Lembrar o que você viu e ouviu, lembretes, redigir mensagens e e-mails e dizer o que há à sua frente.',
  "Remembering what you told it and showed it, reminders, calendar events, and telling you about what's in your photos.":
    'Lembrar o que você contou e mostrou, lembretes, eventos de calendário e dizer o que há nas suas fotos.',
  Remove: 'Remover',
  'Remove file {name}': 'Remover o arquivo {name}',
  'Remove folder {name}': 'Remover a pasta {name}',
  'Remove from this phone': 'Remover deste celular',
  'Remove photo folder {name}': 'Remover a pasta de fotos {name}',
  Rename: 'Renomear',
  'Rename {name}': 'Renomear {name}',
  Resume: 'Retomar',
  Routine: 'Rotina',
  'Runs on your phone, with no account and no tracking.':
    'Roda no seu celular, sem conta e sem rastreamento.',
  'Save and check': 'Salvar e verificar',
  'Save notes': 'Salvar notas',
  'Save wake word': 'Salvar a palavra de ativação',
  'Saved (type to replace)': 'Salvo (digite para substituir)',
  'Saved.': 'Salvo.',
  'Say it': 'Dizer',
  'Say “remember that…” to save a fact.': 'Diga “lembre que…” para guardar um fato.',
  'Say “this is home” where you are to name a place.':
    'Diga “aqui é casa” onde você estiver para dar nome a um lugar.',
  'Says it again': 'Diz de novo',
  'Screen memory': 'Memória da tela',
  'SearXNG server address': 'Endereço do servidor SearXNG',
  'Search notes': 'Buscar notas',
  'Send feedback': 'Enviar feedback',
  Show: 'Mostrar',
  'Show more': 'Mostrar mais',
  'Showing what the microphone hears. Switch to what the phone plays':
    'Mostrando o que o microfone ouve. Mudar para o que o celular reproduz',
  'Showing what the phone plays. Switch to the microphone':
    'Mostrando o que o celular reproduz. Mudar para o microfone',
  'Sidekick doesn’t know your voice yet; it learns it from your next spoken questions.':
    'O Sidekick ainda não conhece sua voz; ele aprende com suas próximas perguntas faladas.',
  'Sidekick hit a problem on this screen. Nothing you saved is lost.':
    'O Sidekick teve um problema nesta tela. Nada do que você guardou foi perdido.',
  'Sidekick is locked': 'O Sidekick está bloqueado',
  'Sidekick is ready: choose above, then it opens.':
    'O Sidekick está pronto: escolha acima e ele abre.',
  'Sidekick is your phone’s assistant.': 'O Sidekick é o assistente do seu celular.',
  'Sidekick needs {size} more free space on this phone.':
    'O Sidekick precisa de mais {size} de espaço livre neste celular.',
  'Sidekick uses {used} · {free} free on the phone':
    'O Sidekick usa {used} · {free} livres no celular',
  'Smaller text': 'Texto menor',
  Someone: 'Alguém',
  'Something to keep': 'Algo para guardar',
  'Something went wrong': 'Algo deu errado',
  'Source: microphone': 'Fonte: microfone',
  'Source: phone audio': 'Fonte: áudio do celular',
  'Speak English': 'Falar em inglês',
  'Speak {name}': 'Falar em {name}',
  Start: 'Iniciar',
  'Start again from the suggested list': 'Começar de novo com a lista sugerida',
  'Start subtitles': 'Iniciar legendas',
  'Start with when: "Every day at 6pm …", "Whenever Sam messages me, …" or "When a notification about my parcel arrives, …".':
    'Comece pelo quando: “Todo dia às 18h …”, “Sempre que o Sam me mandar mensagem, …” ou “Quando chegar uma notificação sobre minha encomenda, …”.',
  'Starting…': 'Iniciando…',
  'Stop excluding {app}': 'Parar de excluir {app}',
  'Stop subtitles': 'Parar legendas',
  'Stop the recording': 'Parar a gravação',
  'Storage used by kind': 'Armazenamento usado por tipo',
  'Subtitles are off.': 'As legendas estão desativadas.',
  'Subtitles could not start. Tap Start to try again.':
    'Não foi possível iniciar as legendas. Toque em Iniciar para tentar de novo.',
  'Suggested (approve, edit or dismiss)': 'Sugeridos (aprovar, editar ou dispensar)',
  'Suggested from what you said (only used once you approve)':
    'Sugerido a partir do que você disse (só usado depois que você aprovar)',
  'Suggested {kind}': 'Sugerido: {kind}',
  'Switch lights, heating and other devices by asking, through Apple Home on this iPhone, or through your own Home Assistant box on your Wi-Fi (the box is used when you enter one).':
    'Controle luzes, aquecimento e outros dispositivos pedindo, pelo Apple Casa neste iPhone ou pela sua própria caixa Home Assistant no seu Wi-Fi (a caixa é usada quando você informa uma).',
  'Switch lights, heating and other devices by asking, through your own Home Assistant box on your Wi-Fi.':
    'Controle luzes, aquecimento e outros dispositivos pedindo, pela sua própria caixa Home Assistant no seu Wi-Fi.',
  'Switch on “Sidekick voice typing” in the list that opens.':
    'Ative “Digitação por voz do Sidekick” na lista que abrir.',
  'Take back in phone settings': 'Revogar nos ajustes do celular',
  'Tap one to add it.': 'Toque em uma para adicioná-la.',
  'That is not an address. Use the one you open Home Assistant with in your browser.':
    'Isso não é um endereço. Use o que você usa para abrir o Home Assistant no navegador.',
  'The address and token were removed from this phone.':
    'O endereço e o token foram removidos deste celular.',
  'The lines were deleted.': 'As linhas foram excluídas.',
  'The passphrase could not be kept on this phone.':
    'Não foi possível guardar a frase secreta neste celular.',
  'The picture model is on this phone ({size} GB).':
    'O modelo de imagens está neste celular ({size} GB).',
  'The wake word can\'t be empty. Keeping "{word}".':
    'A palavra de ativação não pode ficar vazia. Mantendo “{word}”.',
  'The {name} voice isn’t downloaded, so it can’t be spoken offline. Translations are still shown.':
    'A voz de {name} não está baixada, então não pode ser falada offline. As traduções continuam sendo mostradas.',
  'There is nothing copied.': 'Não há nada copiado.',
  'They do not fit.': 'Não cabem.',
  'Things they say about themselves (“I live in Leeds”) are suggested here.':
    'O que a pessoa diz sobre si (“moro em Leeds”) é sugerido aqui.',
  'Things you share, copy, pick as a screenshot or say are kept on this phone. Ask about them in the chat. Dates in them can become reminders you approve here.':
    'O que você compartilha, copia, escolhe como captura de tela ou diz é guardado neste celular. Pergunte sobre isso no chat. As datas podem virar lembretes que você aprova aqui.',
  'This can’t be undone.': 'Isso não pode ser desfeito.',
  'This iPhone can’t hear {name} offline. You can still speak; your words are shown and spoken in {name}.':
    'Este iPhone não consegue ouvir {name} offline. Você ainda pode falar; suas palavras são mostradas e faladas em {name}.',
  'This note was deleted.': 'Esta nota foi excluída.',
  'This person was deleted.': 'Esta pessoa foi excluída.',
  'This phone': 'Este celular',
  'This phone has no {name} voice, so translations are shown but not spoken.':
    'Este celular não tem voz de {name}, então as traduções são mostradas mas não faladas.',
  'Tick what you want. The phone asks about each one only when you tap Allow. Anything else asks the first time you need it. Every time Sidekick uses another app, a card asks first; you can change that in Settings.':
    'Marque o que quiser. O celular pergunta sobre cada um só quando você toca em Permitir. O resto pergunta na primeira vez que for preciso. Toda vez que o Sidekick usar outro app, um cartão pergunta antes; você pode mudar isso em Configurações.',
  Title: 'Título',
  'To hear {name}, Sidekick needs a {mb} MB download once (then it works offline). You can still speak; they can reply after it is in.':
    'Para ouvir {name}, o Sidekick precisa de um download único de {mb} MB (depois funciona offline). Você ainda pode falar; a pessoa poderá responder depois que terminar.',
  'To-dos and reminders': 'Tarefas e lembretes',
  'Together your choices use about {total} in the long run (anything kept for ever counted for a year); {room} is free for them.':
    'Suas escolhas juntas usarão cerca de {total} a longo prazo (o que é guardado para sempre conta como um ano); {room} estão livres para elas.',
  'Translating text needs nothing: Sidekick does it itself. Interpreting a conversation needs a speech model for the other person’s language. Languages that share a model are one download, and the phone’s own voice for a language is installed separately.':
    'Traduzir texto não precisa de nada: o Sidekick faz isso sozinho. Interpretar uma conversa precisa de um modelo de fala para o idioma da outra pessoa. Idiomas que compartilham um modelo são um único download, e a voz do próprio celular para um idioma é instalada separadamente.',
  'Translating…': 'Traduzindo…',
  'Turn an app off and Sidekick never reads, keeps or summarises its notifications, and cannot reply to or clear them. Notifications an app marks as private on the lock screen, and authenticator and password apps, are left alone. Apps appear here after they first post a notification.':
    'Desative um app e o Sidekick nunca lerá, guardará nem resumirá as notificações dele, nem poderá respondê-las ou apagá-las. Notificações que um app marca como privadas na tela de bloqueio, e apps de autenticação e de senhas, são deixados de lado. Os apps aparecem aqui depois de postarem a primeira notificação.',
  'Turn on': 'Ativar',
  'Turn on voice typing keyboard': 'Ativar o teclado de digitação por voz',
  'Type {word} to confirm': 'Digite {word} para confirmar',
  Undo: 'Desfazer',
  Unlock: 'Desbloquear',
  'Up to {n} feeds.': 'Até {n} feeds.',
  'Use all Recommended values': 'Usar todos os valores recomendados',
  'Use contact {name}': 'Usar o contato {name}',
  'Use {name}': 'Usar {name}',
  'Version {v}': 'Versão {v}',
  'Video position': 'Posição do vídeo',
  'Wait for Wi-Fi': 'Esperar o Wi-Fi',
  'Waiting for Wi-Fi…': 'Esperando o Wi-Fi…',
  'Waiting for an internet connection…': 'Esperando uma conexão com a internet…',
  'Waiting for sound…': 'Esperando som…',
  'Waiting for you to turn it on in Android’s Accessibility settings.':
    'Esperando você ativar nos ajustes de acessibilidade do Android.',
  'Wake word set to "{word}".': 'Palavra de ativação definida como “{word}”.',
  What: 'O quê',
  'What Sidekick does': 'O que o Sidekick faz',
  'What is sent: your command, or a request for your device list, with the access token, to the address below and nowhere else. Nothing goes to any cloud. Unlocking a door, disarming an alarm or opening a garage always asks you to confirm first.':
    'O que é enviado: seu comando, ou um pedido da lista de dispositivos, com o token de acesso, para o endereço abaixo e para nenhum outro lugar. Nada vai para nenhuma nuvem. Destrancar uma porta, desarmar um alarme ou abrir uma garagem sempre pede sua confirmação antes.',
  "What it's good at": 'No que ele é bom',
  'What should Sidekick be able to use?': 'O que o Sidekick deve poder usar?',
  'What the camera saw': 'O que a câmera viu',
  'When, e.g. “next Tuesday at 3” (optional)': 'Quando, p. ex. “próxima terça às 3” (opcional)',
  'While it is on, Android shows a notice that the service can see what is on your screen, and Sidekick shows a notification with a Pause button. Some apps hide their text from every app that is not a screen reader; Sidekick cannot read those.':
    'Enquanto estiver ativado, o Android mostra um aviso de que o serviço pode ver o que há na tela, e o Sidekick mostra uma notificação com um botão Pausar. Alguns apps escondem o texto de qualquer app que não seja um leitor de tela; o Sidekick não consegue ler esses.',
  'Wikipedia text is CC BY-SA 4.0; news headlines from GDELT (gdeltproject.org) link to the publisher.':
    'O texto da Wikipédia é CC BY-SA 4.0; as manchetes de notícias do GDELT (gdeltproject.org) levam ao editor.',
  'Working out time left…': 'Calculando o tempo restante…',
  'Works offline': 'Funciona offline',
  'Write a note': 'Escreva uma nota',
  'Write something to keep': 'Escreva algo para guardar',
  Yes: 'Sim',
  You: 'Você',
  'You are off the record, so nothing can be kept right now.':
    'Você está no modo confidencial, então nada pode ser guardado agora.',
  'Your data stays on your phone': 'Seus dados ficam no seu celular',
  'Your iPhone has its own on-device speech and voices. Translating text needs nothing to download. Add a language’s dictation under Settings → General → Keyboard → Dictation and its voice under Accessibility → Spoken Content.':
    'Seu iPhone tem reconhecimento de fala e vozes próprios no aparelho. Traduzir texto não exige download. Adicione o ditado de um idioma em Ajustes → Geral → Teclado → Ditado e a voz dele em Acessibilidade → Conteúdo Falado.',
  'Your phone blocks this (Advanced Protection or a restriction), so it cannot be turned on.':
    'Seu celular bloqueia isto (Proteção avançada ou uma restrição), então não é possível ativar.',
  'Your places': 'Seus lugares',
  'Your routines ({n} of {max})': 'Suas rotinas ({n} de {max})',
  'agreed to notes': 'concordou com as notas',
  'build {n}': 'build {n}',
  'call someone after you confirm on a card':
    'ligar para alguém depois que você confirmar em um cartão',
  'failed.': 'falhou.',
  'failed:': 'falhou:',
  fast: 'rápido',
  'find a number or email when you say a name':
    'encontrar um número ou e-mail quando você diz um nome',
  'find and show photos when you ask': 'encontrar e mostrar fotos quando você pede',
  'last ran {when}': 'última execução {when}',
  medium: 'médio',
  'not available': 'não disponível',
  paused: 'em pausa',
  photo: 'foto',
  'play songs and videos in your music apps': 'tocar músicas e vídeos nos seus apps de música',
  'read what you missed and answer messages after you confirm; show reminders':
    'ler o que você perdeu e responder mensagens depois que você confirmar; mostrar lembretes',
  'say where you are and what is near': 'dizer onde você está e o que há por perto',
  selected: 'selecionado',
  slower: 'mais lento',
  'tell you what is coming up and add events after you confirm':
    'dizer o que vem por aí e adicionar eventos depois que você confirmar',
  to: 'às',
  'write an email in your email app, ready for you to send':
    'escrever um e-mail no seu app de e-mail, pronto para enviar',
  '{name} is forgotten. This can’t be undone.':
    '{name} será esquecido. Isso não pode ser desfeito.',
  '{notes} notes, {files} passages read, {events} events, {notifications} notifications kept.':
    '{notes} notas, {files} trechos lidos, {events} eventos, {notifications} notificações guardadas.',
  '{n} days': '{n} dias',
  '{n} downloads take about {size} on this phone. {free} is free.':
    '{n} downloads ocupam cerca de {size} neste celular. {free} estão livres.',
  '{n} kept screens will be deleted from this phone. This can’t be undone.':
    '{n} telas guardadas serão excluídas deste celular. Isso não pode ser desfeito.',
  '1 kept screen will be deleted from this phone. This can’t be undone.':
    '1 tela guardada será excluída deste celular. Isso não pode ser desfeito.',
  '{n} lines': '{n} linhas',
  '1 line': '1 linha',
  '{n} memories': '{n} lembranças',
  '{n} passages read.': '{n} trechos lidos.',
  '1 passage read.': '1 trecho lido.',
  '{n} positions kept.': '{n} posições guardadas.',
  '1 position kept.': '1 posição guardada.',
  '{n} screens kept.': '{n} telas guardadas.',
  '{phone} · {speed} for AI': '{phone} · {speed} para IA',
  '"{word}" can\'t be used as a wake word (unsupported letters). Keeping "{kept}".':
    '“{word}” não pode ser usada como palavra de ativação (letras não compatíveis). Mantendo “{kept}”.',
  'App password': 'Senha de app',
  'Ask Sidekick to read your newest mail, find a message, or write a draft, using your own mailbox.':
    'Peça ao Sidekick para ler seu e-mail mais recente, encontrar uma mensagem ou escrever um rascunho, usando sua própria caixa de entrada.',
  'Connected. Mail is on: ask about your mail in the chat.':
    'Conectado. O e-mail está ativado: pergunte sobre seu e-mail no chat.',
  'Incoming mail server (IMAP)': 'Servidor de e-mail de entrada (IMAP)',
  'Mail works on Android only for now: this phone cannot connect a mailbox.':
    'O e-mail só funciona no Android por enquanto: este celular não consegue conectar uma caixa de entrada.',
  'Outgoing mail server (SMTP), if different':
    'Servidor de e-mail de saída (SMTP), se for diferente',
  'Paste the app password': 'Cole a senha de app',
  'Sidekick connects to the servers you type below and to nothing else, always encrypted, and only while you ask. Your mail is read on this phone and is not kept; the password stays in the secure keystore, not in exports or backups. Nothing is sent or saved to your mailbox until you tap Send or Save to Drafts on the card showing the mail.':
    'O Sidekick só se conecta aos servidores que você digita abaixo, sempre criptografado e somente quando você pede. Seu e-mail é lido neste celular e não é guardado; a senha fica no cofre seguro, não em exportações nem backups. Nada é enviado ou salvo na sua caixa de entrada até você tocar em Enviar ou Salvar em rascunhos no cartão do e-mail.',
  'The mail settings and password were removed from this phone.':
    'As configurações de e-mail e a senha foram removidas deste celular.',
  'Use an app password made in your mail account’s security page, not your main password. Port 993 (SSL/TLS) is used for incoming mail unless you add another, such as imap.example.org:993; outgoing uses 465, or add :587 for STARTTLS.':
    'Use uma senha de app criada na página de segurança da sua conta de e-mail, não a senha principal. Para e-mail de entrada, a porta 993 (SSL/TLS) é usada, a menos que você adicione outra, como imap.example.org:993; a de saída usa 465, ou adicione :587 para STARTTLS.',
  'User name': 'Nome de usuário',
  'your email address': 'seu endereço de e-mail',
  '(auto)': '(auto)',
  '1 file': '1 ficheiro',
  '1 hour': '1 hora',
  '1 message is waiting its turn.': '1 mensagem aguarda a sua vez.',
  '1 message, up to the latest.': '1 mensagem, até à mais recente.',
  '1 minute': '1 minuto',
  '1 minute ago': 'há 1 minuto',
  '1 photo': '1 foto',
  'A document, spreadsheet, picture, recording, video or any file to ask about':
    'Um documento, folha de cálculo, imagem, gravação, vídeo ou qualquer ficheiro sobre o qual perguntar',
  'A message can carry up to {n} photos and files.':
    'Uma mensagem pode levar até {n} fotos e ficheiros.',
  'About “{subject}”': 'Sobre «{subject}»',
  'Adding in {n} s': 'A adicionar em {n} s',
  'Saving in {n} s': 'A guardar em {n} s',
  'Allow the camera to capture.': 'Permite que a câmara capture.',
  'Answer ready': 'Resposta pronta',
  'Answer: {text}': 'Resposta: {text}',
  'Answered in {n} s': 'Respondeu em {n} s',
  'As a PDF': 'Como PDF',
  'As text': 'Como texto',
  'Ask anything, or tap the camera.': 'Pergunta o que quiseres ou toca na câmara.',
  'Asked Sidekick': 'Perguntou ao Sidekick',
  'Asking about the part you picked': 'A perguntar sobre a parte escolhida',
  'Asking about the shared picture': 'A perguntar sobre a imagem partilhada',
  'Asking about your screen': 'A perguntar sobre o teu ecrã',
  'Asking about your screen (text only)': 'A perguntar sobre o teu ecrã (só texto)',
  'At {time}': 'Em {time}',
  'Attached: {name}': 'Anexado: {name}',
  'Back camera': 'Câmara traseira',
  Call: 'Ligar',
  'Calling in {n} s': 'A ligar em {n} s',
  'Camera memory is off': 'A memória da câmara está desligada',
  'Camera permission is needed.': 'É preciso permissão para a câmara.',
  Cancelled: 'Cancelado',
  'Captured · keep holding to add a voice note':
    'Capturado · continua a premir para adicionar uma nota de voz',
  Copied: 'Copiado',
  Copy: 'Copiar',
  "Couldn't connect. Check your internet and try again.":
    'Não foi possível ligar. Verifica a tua internet e tenta novamente.',
  "Couldn't cut that part out.": 'Não foi possível recortar essa parte.',
  "Couldn't hear you. {reason}": 'Não consegui ouvir-te. {reason}',
  "Couldn't keep that.": 'Não foi possível guardar isso.',
  "Couldn't open the file picker.": 'Não foi possível abrir o seletor de ficheiros.',
  "Couldn't read the screen (the app on screen may block it, or Read the screen text is off in Settings).":
    'Não foi possível ler o ecrã (a aplicação no ecrã pode bloqueá-lo, ou «Ler o texto do ecrã» está desligado nas Definições).',
  "Couldn't save the sheet.": 'Não foi possível guardar a folha.',
  "Couldn't save. {reason}": 'Não foi possível guardar. {reason}',
  "Couldn't start listening. {reason}": 'Não foi possível começar a ouvir. {reason}',
  "Couldn't start the live camera.": 'Não foi possível iniciar a câmara em direto.',
  "Couldn't take the photo. {reason}": 'Não foi possível tirar a foto. {reason}',
  "Couldn't take the video. {reason}": 'Não foi possível gravar o vídeo. {reason}',
  'Delete this exchange?': 'Apagar esta troca?',
  'Delete this moment?': 'Apagar este momento?',
  'Deleted that moment.': 'Momento apagado.',
  'Deleted. The chat’s summary is being written again without it.':
    'Apagado. O resumo da conversa está a ser escrito de novo sem isto.',
  'Deleted. The chat’s summary was cleared, as it could have held it.':
    'Apagado. O resumo da conversa foi limpo, porque podia incluí-lo.',
  "Didn't work": 'Não funcionou',
  Document: 'Documento',
  'E-book': 'E-book',
  'Earlier conversation': 'Conversa anterior',
  Editing: 'A editar',
  'Editing a queued message: it waits until you send.':
    'A editar uma mensagem em espera: aguarda até a enviares.',
  'Editing your last question: sending replaces it and its answer.':
    'A editar a tua última pergunta: ao enviar, substitui-a e à sua resposta.',
  'Email it': 'Enviar por e-mail',
  File: 'Ficheiro',
  'File {i} of {n}: {status}': 'Ficheiro {i} de {n}: {status}',
  'From earlier in this chat, {day}: {quote}. Go to it':
    'De mais cedo nesta conversa, {day}: {quote}. Ir para lá',
  'From your memory · {label}': 'Da tua memória · {label}',
  'Front camera': 'Câmara frontal',
  'Getting ready, sends by itself': 'A preparar, envia-se sozinha',
  'Getting ready…': 'A preparar…',
  'Getting ready, about {n} s…': 'A preparar, cerca de {n} s…',
  'Thinking…': 'A pensar…',
  'Loading the model…': 'A carregar o modelo…',
  'Loading model…': 'A carregar o modelo…',
  'Testing {chip} (first run only)…': 'A testar {chip} (só na primeira vez)…',
  'How can I help?': 'Como posso ajudar?',
  'I couldn’t make the file.': 'Não consegui criar o ficheiro.',
  'I couldn’t read that to answer. Try sending it again.':
    'Não consegui lê-lo para responder. Tenta enviá-lo de novo.',
  "I didn't catch that.": 'Não percebi.',
  "I stopped to listen, but didn't catch what you said. Please say it again.":
    'Parei para ouvir, mas não percebi o que disseste. Diz outra vez, por favor.',
  'Instructions only: nothing around you is transcribed; say “Sidekick …” or hold the mic.':
    'Só instruções: nada à tua volta é transcrito; diz «Sidekick …» ou mantém o microfone premido.',
  'Interrupted — check before trying again.': 'Interrompido — verifica antes de tentares de novo.',
  'It waits until this answer is finished': 'Aguarda até esta resposta terminar',
  'Keep it': 'Manter',
  'Let go to send, slide away to keep': 'Solta para enviar, desliza para manter',
  'Let go when done': 'Solta quando terminares',
  'Listen is on with Instructions only: I wait for {wake} and nothing else around you is written down or kept. {ask}':
    'A escuta está ligada só para instruções: espero por {wake} e nada mais à tua volta é escrito ou guardado. {ask}',
  'Listen is on: I write down what is said around you and keep it, with short notes of each conversation, in Memory (the menu at the top left). {ask} Anything else you say is kept, not answered.':
    'A escuta está ligada: escrevo o que se diz à tua volta e guardo-o, com notas curtas de cada conversa, na Memória (o menu no canto superior esquerdo). {ask} Tudo o resto que disseres é guardado, mas não respondido.',
  'Listen is on: what is said around you is shown here as it is heard, but not kept. {ask} Anything else you say is not answered.':
    'A escuta está ligada: o que se diz à tua volta aparece aqui à medida que é ouvido, mas não é guardado. {ask} Tudo o resto que disseres não é respondido.',
  'Listening paused. Tap to resume.': 'Escuta em pausa. Toca para retomar.',
  'Listening {time}': 'A ouvir {time}',
  'Listening, tap when done': 'A ouvir, toca quando terminares',
  'Listening. {hint}': 'A ouvir. {hint}',
  'Long-press to select text': 'Prime sem soltar para selecionar texto',
  'Look it up online': 'Procurar online',
  'Microphone permission is needed.': 'É preciso permissão para o microfone.',
  'New conversation, {gap}': 'Nova conversa, {gap}',
  Next: 'Seguinte',
  'No screenshot to save (the app on screen may block them).':
    'Não há captura de ecrã para guardar (a aplicação no ecrã pode bloqueá-las).',
  'Not keeping video: storage is low. {cam}': 'A não guardar vídeo: pouco armazenamento. {cam}',
  'Nothing heard yet.': 'Ainda nada ouvido.',
  'Nothing you say here is saved.': 'Nada do que disseres aqui é guardado.',
  Notification: 'Notificação',
  'Off the record: nothing is saved. Leave it to save photos.':
    'Confidencial: nada é guardado. Sai deste modo para guardar fotos.',
  Offline: 'Offline',
  'Offline · no internet': 'Offline · sem internet',
  'Offline: answers come only from this phone. Tap to allow online lookup.':
    'Offline: as respostas vêm só deste telefone. Toca para permitir a pesquisa online.',
  'Offline: no internet. Answers come only from this phone.':
    'Offline: sem internet. As respostas vêm só deste telefone.',
  'One-time setup': 'Configuração única',
  Online: 'Online',
  'Online: questions may be looked up on Wikipedia and DuckDuckGo. Tap to go offline.':
    'Online: as perguntas podem ser pesquisadas na Wikipédia e no DuckDuckGo. Toca para ficar offline.',
  'Only hear what I say to Sidekick': 'Ouvir só o que digo ao Sidekick',
  'Open saved facts': 'Abrir factos guardados',
  'Open {title}': 'Abrir {title}',
  'Opening the browser…': 'A abrir o navegador…',
  'Opening the file…': 'A abrir o ficheiro…',
  'Opens in your browser': 'Abre no teu navegador',
  'Opens your email app with a draft saying the reason and what was asked for. You can change it before sending; the picture isn’t attached. Reports help make the picture tool safer.':
    'Abre a tua aplicação de e-mail com um rascunho que indica o motivo e o que foi pedido. Podes alterá-lo antes de enviar; a imagem não é anexada. Os relatórios ajudam a tornar a ferramenta de imagens mais segura.',
  PDF: 'PDF',
  'PDF · {name}': 'PDF · {name}',
  'Pause when done': 'Faz uma pausa quando terminares',
  'Paused while the phone is locked': 'Em pausa enquanto o telefone está bloqueado',
  'Paused. {cam} is not filming': 'Em pausa. {cam} não está a filmar',
  'Person {n}': 'Pessoa {n}',
  'Photo {name}': 'Foto {name}',
  Picture: 'Imagem',
  'Picture Sidekick drew': 'Imagem que o Sidekick desenhou',
  'Picture from {time}': 'Imagem das {time}',
  'Play video {name}': 'Reproduzir o vídeo {name}',
  'Play video {name}, {length}': 'Reproduzir o vídeo {name}, {length}',
  Queued: 'Em fila',
  'Reading the recording': 'A ler a gravação',
  'Reading the screen…': 'A ler o ecrã…',
  'Reading the video': 'A ler o vídeo',
  'Reading {name}…': 'A ler {name}…',
  'Reading {name}… {pct}%': 'A ler {name}… {pct}%',
  'Reading… {pct}%': 'A ler… {pct}%',
  Recording: 'Gravação',
  'Recording · {name}': 'Gravação · {name}',
  'Remove {label}': 'Remover {label}',
  'Report this picture': 'Denunciar esta imagem',
  'Routine: {name}': 'Rotina: {name}',
  'Saved photo': 'Foto guardada',
  'Saved photo with note: “{note}”': 'Foto guardada com nota: «{note}»',
  'Saved screenshot': 'Captura de ecrã guardada',
  'Scheduling in {n} s': 'A agendar em {n} s',
  Screen: 'Ecrã',
  'Search with Google Lens': 'Pesquisar com o Google Lens',
  'Selected text · {text}': 'Texto selecionado · {text}',
  'Send now': 'Enviar agora',
  'Send the report?': 'Enviar o relatório?',
  'Sending in {n} s': 'A enviar em {n} s',
  'Share as PDF': 'Partilhar como PDF',
  'Share as a Word file': 'Partilhar como ficheiro Word',
  'Share chat from here': 'Partilhar a conversa a partir daqui',
  'Share the PDF anyway': 'Partilhar o PDF mesmo assim',
  'Share {name}': 'Partilhar {name}',
  'Shared to Sidekick. Keep it to ask about later?':
    'Partilhado com o Sidekick. Guardar para perguntar mais tarde?',
  'Show what is heard, here': 'Mostrar aqui o que é ouvido',
  'Show {n} more': 'Mostrar mais {n}',
  'Shows what was said before': 'Mostra o que foi dito antes',
  "Sidekick couldn't read or save that just now. Try again.":
    'O Sidekick não conseguiu ler nem guardar isso agora. Tenta novamente.',
  'Sidekick downloads its AI once ({size}, best on Wi-Fi), then runs on this phone.':
    'O Sidekick descarrega a sua IA uma só vez ({size}, de preferência por Wi-Fi) e depois funciona neste telefone.',
  'Sidekick needs your permission for that. You can allow it in Settings.':
    'O Sidekick precisa da tua permissão para isso. Podes permiti-la nas Definições.',
  Slides: 'Diapositivos',
  'Slowed down to save battery': 'Abrandado para poupar bateria',
  'Slowed down: the phone is short of memory': 'Abrandado: o telefone tem pouca memória',
  'Slowed down: the phone is warm': 'Abrandado: o telefone está quente',
  'Some letters here can’t be shown in a PDF made on the phone (they would show as “?”). A Word file keeps every script.':
    'Algumas letras aqui não podem ser mostradas num PDF criado no telefone (apareceriam como «?»). Um ficheiro Word mantém todos os alfabetos.',
  'Something went wrong answering that. Try again.':
    'Algo correu mal ao responder. Tenta novamente.',
  'Something went wrong. Try again.': 'Algo correu mal. Tenta novamente.',
  'A file Sidekick needs arrived damaged or changed, so it was deleted. Try again, on Wi-Fi if you can.':
    'Um ficheiro de que o Sidekick precisa chegou danificado ou alterado e foi eliminado. Tenta novamente, de preferência por Wi-Fi.',
  'Sorry, looking at the picture took too long on this phone, so I stopped. Please try again, or ask about the text in it.':
    'Desculpa, ver a imagem demorou demasiado neste telefone, por isso parei. Tenta novamente, ou pergunta pelo texto que ela contém.',
  'Sorry, that took too long on this phone, so I stopped. Please try again.':
    'Desculpa, isso demorou demasiado neste telefone, por isso parei. Tenta novamente.',
  'Sources · {n}': 'Fontes · {n}',
  Spreadsheet: 'Folha de cálculo',
  'Stopped.': 'Parado.',
  'Stops listening and asks what you said': 'Para de ouvir e pergunta o que disseste',
  'Stops listening and sends what you said': 'Para de ouvir e envia o que disseste',
  'Stops listening and sends what you said. It waits until this answer is finished.':
    'Para de ouvir e envia o que disseste. Aguarda até esta resposta terminar.',
  'Stops listening. Your words stay in the box to edit or send.':
    'Para de ouvir. As tuas palavras ficam na caixa para editar ou enviar.',
  'Stops the answer being written': 'Para a escrita da resposta',
  'Subject: {subject}': 'Assunto: {subject}',
  Talk: 'Falar',
  'Tap Send when done': 'Toca em Enviar quando terminares',
  'Tap the mic when done': 'Toca no microfone quando terminares',
  'Tap to stop reading aloud. Long-press to select text':
    'Toca para parar a leitura em voz alta. Prime sem soltar para selecionar texto',
  'Tap to talk, then tap Send. Or hold to talk and let go to send.':
    'Toca para falar e depois toca em Enviar. Ou mantém premido para falar e solta para enviar.',
  'Tell the developer this picture is harmful or wrong':
    'Diz ao programador que esta imagem é prejudicial ou errada',
  Text: 'Texto',
  'That app is no longer waiting for the text. Copy it instead.':
    'Essa aplicação já não está à espera do texto. Copia-o em vez disso.',
  "The AI didn't load. {reason}": 'A IA não carregou. {reason}',
  'The answer is in Sidekick on your phone.': 'A resposta está no Sidekick, no teu telefone.',
  'The photo that would be sent to Google Lens': 'A foto que seria enviada ao Google Lens',
  'The picture, the video of it and what was written down about it are removed from this phone.':
    'A imagem, o vídeo dela e o que foi escrito sobre ela são removidos deste telefone.',
  'The question and its answer leave the chat and memory.':
    'A pergunta e a sua resposta saem da conversa e da memória.',
  'The question and its answer leave the chat and memory. If the chat’s running summary held it, the summary is written again from what is left.':
    'A pergunta e a sua resposta saem da conversa e da memória. Se o resumo da conversa as incluía, é escrito de novo com o que resta.',
  'The video file is no longer on this phone, so it can’t be played here.':
    'O ficheiro de vídeo já não está neste telefone, por isso não pode ser reproduzido aqui.',
  "There isn't enough room on this phone. Free some space, then try again.":
    'Não há espaço suficiente neste telefone. Liberta algum espaço e tenta novamente.',
  'Thought {n} s': 'Pensou {n} s',
  'To ask me something, say {wake} first, or use the mic or the keyboard.':
    'Para me perguntares algo, diz primeiro {wake} ou usa o microfone ou o teclado.',
  'To: {recipients}': 'Para: {recipients}',
  Today: 'Hoje',
  'Transcribing…': 'A transcrever…',
  'Turning it into text on this phone… {pct}%. You can leave the app; it carries on.':
    'A converter em texto neste telefone… {pct}%. Podes sair da aplicação; continua.',
  'Turning its speech into text on this phone… {pct}%. You can leave the app; it carries on.':
    'A converter a fala em texto neste telefone… {pct}%. Podes sair da aplicação; continua.',
  'USB camera': 'Câmara USB',
  'Version {i} of {n}': 'Versão {i} de {n}',
  'Video still': 'Fotograma do vídeo',
  'Video · {name}': 'Vídeo · {name}',
  'Voice chat ended: I heard nothing.': 'Conversa por voz terminada: não ouvi nada.',
  'Voice {id}': 'Voz {id}',
  'Waiting for internet: sends by itself': 'À espera de internet: envia-se sozinha',
  'Watching. {cam}': 'A observar. {cam}',
  'Web page': 'Página web',
  'Web page · {name}': 'Página web · {name}',
  'What is wrong with it?': 'O que está errado?',
  'Word document': 'Documento Word',
  Yesterday: 'Ontem',
  'Your note': 'A tua nota',
  Zip: 'Zip',
  'a video link': 'uma ligação de vídeo',
  'answered in {n} s': 'respondeu em {n} s',
  'at {time}': 'às {time}',
  'just now': 'agora mesmo',
  'low {temp}': 'mín. {temp}',
  'not saved': 'não guardado',
  'not sent': 'não enviado',
  'yesterday at {time}': 'ontem às {time}',
  '{action} in {app}': '{action} em {app}',
  '{a} and {b}': '{a} e {b}',
  '{day} at {time}': '{day} às {time}',
  '{error} Close it with the ✕ to ask about something else.':
    '{error} Fecha-o com o ✕ para perguntares outra coisa.',
  '{hours} {minutes} later': '{hours} {minutes} depois',
  '{h} h later': '{h} h depois',
  '{h} h {m} min later': '{h} h {m} min depois',
  '{i} of {n} · {question}': '{i} de {n} · {question}',
  '{label} attached': '{label} anexada',
  '{label}, available in a moment': '{label}, disponível dentro de momentos',
  '{label}. Hide the sources': '{label}. Ocultar as fontes',
  '{label}. Show the sources': '{label}. Mostrar as fontes',
  '{lens} camera': 'Câmara {lens}',
  '{n} files': '{n} ficheiros',
  '{n} hours': '{n} horas',
  '{n} messages are waiting their turn.': '{n} mensagens aguardam a sua vez.',
  '{n} messages, up to the latest.': '{n} mensagens, até à mais recente.',
  '{n} min ago': 'há {n} min',
  '{n} min later': '{n} min depois',
  '{n} minutes': '{n} minutos',
  '{n} minutes ago': 'há {n} minutos',
  '{reason}. {cam}': '{reason}. {cam}',
  '{span} later': '{span} depois',
  '{status} · {n} s': '{status} · {n} s',
  '{type} · {name}': '{type} · {name}',
  '{who}, {when}: {text}': '{who}, {when}: {text}',
  '…and {n} more': '… e mais {n}',
  'Listening for “{phrase}”': 'A ouvir «{phrase}»',
  '24 more European languages heard and translated into English (0.5 GB on Wi-Fi).':
    'Mais 24 línguas europeias são ouvidas e traduzidas para inglês (0,5 GB por Wi-Fi).',
  '480p video (about 0.27 GB an hour) and fewer frames, for longer on one charge.':
    'Vídeo a 480p (cerca de 0,27 GB por hora) e menos fotogramas, para durar mais com uma carga.',
  'A SearXNG address (https) used for online lookups; empty for none.':
    'Um endereço SearXNG (https) usado para pesquisas online; vazio para nenhum.',
  'A Sidekick keyboard with a microphone: tap it and speak to type in any app (switched on in the phone’s keyboard settings).':
    'Um teclado Sidekick com microfone: toca nele e fala para escrever em qualquer aplicação (ativa-se nas definições do teclado do telefone).',
  'A card asks first each time Sidekick reads or uses another app or phone function; sending, sharing or deleting always asks, even when this is off.':
    'Um cartão pergunta primeiro sempre que o Sidekick lê ou usa outra aplicação ou função do telefone; enviar, partilhar ou apagar pergunta sempre, mesmo com isto desligado.',
  'A light tick on send, cancel and when listening starts.':
    'Um toque leve ao enviar, cancelar e quando a escuta começa.',
  'A plugged-in USB camera or the phone camera.': 'Uma câmara USB ligada ou a câmara do telefone.',
  'A read-only copy of your contacts, for numbers and naming voices.':
    'Uma cópia só de leitura dos teus contactos, para números e para dar nomes a vozes.',
  'A searchable memory copy of events; asking about your calendar works without it.':
    'Uma cópia pesquisável dos eventos na memória; perguntar pela tua agenda funciona sem ela.',
  'A shortcut with that name in the Shortcuts app': 'Um atalho com esse nome na app Atalhos',
  'Add a folder (the folder picker opens) or remove one by name.':
    'Adiciona uma pasta (abre o seletor de pastas) ou remove uma pelo nome.',
  'Add a photo folder (the folder picker opens) or remove one by name.':
    'Adiciona uma pasta de fotos (abre o seletor de pastas) ou remove uma pelo nome.',
  'Add and change events': 'Adicionar e alterar eventos',
  'Add files (the file picker opens) or remove one by name.':
    'Adiciona ficheiros (abre o seletor de ficheiros) ou remove um pelo nome.',
  'Add the Ask Sidekick tile.': 'Adiciona o mosaico «Perguntar ao Sidekick».',
  'Add the Sidekick widget.': 'Adiciona o widget do Sidekick.',
  'Add the place you are at now, or remove one by name.':
    'Adiciona o lugar onde estás agora ou remove um pelo nome.',
  'After a 5 s countdown, at once, or ask first.':
    'Após uma contagem de 5 s, de imediato ou a perguntar primeiro.',
  'After you tap the mic, stop listening when you pause for a few seconds.':
    'Depois de tocares no microfone, para de ouvir quando fazes uma pausa de alguns segundos.',
  'Alarms and timers': 'Alarmes e temporizadores',
  'All memories, people, facts, photos, video, settings and models.':
    'Todas as memórias, pessoas, factos, fotos, vídeos, definições e modelos.',
  'An encrypted backup file to keep, and restoring from one.':
    'Um ficheiro de cópia de segurança cifrado para guardar, e o restauro a partir de um.',
  'An iPhone doesn’t let an app read the sound of another app or of a call, so I can’t subtitle what the phone is playing. Live captions can show what the microphone hears, so play it out loud next to the phone.':
    'Um iPhone não deixa uma aplicação ler o som de outra aplicação ou de uma chamada, por isso não consigo legendar o que o telefone está a reproduzir. As legendas em direto podem mostrar o que o microfone ouve, por isso reproduz em voz alta junto ao telefone.',
  'Android asks before Sidekick may read what the phone is playing. You said no, so subtitles are off. Tap Start to be asked again.':
    'O Android pergunta antes de o Sidekick poder ler o que o telefone está a reproduzir. Disseste que não, por isso as legendas estão desligadas. Toca em Iniciar para voltares a ser questionado.',
  'Android gives the phone’s playing sound only to apps with the microphone permission. Allow the microphone for Sidekick, then tap Start.':
    'O Android só dá o som que o telefone reproduz a aplicações com permissão de microfone. Permite o microfone ao Sidekick e toca em Iniciar.',
  'Android only': 'Só Android',
  'Android’s Alarms & reminders permission, so nothing runs late.':
    'A permissão «Alarmes e lembretes» do Android, para que nada corra com atraso.',
  'Answer about birthdays': 'Responder sobre aniversários',
  'Answer about your steps, distance, sleep, heart rate and workouts from the phone’s health data.':
    'Responde sobre os teus passos, distância, sono, ritmo cardíaco e treinos com os dados de saúde do telefone.',
  'Answer about your steps, distance, sleep, heart rate and workouts from the phone’s health data. Read when you ask; nothing is stored or sent.':
    'Responde sobre os teus passos, distância, sono, ritmo cardíaco e treinos com os dados de saúde do telefone. Lidos quando perguntas; nada é guardado nem enviado.',
  'Answer from your calendar and add or change events after you confirm.':
    'Responde com a tua agenda e adiciona ou altera eventos depois de confirmares.',
  'Apple Health permission for each kind of data (asked the first time)':
    'Permissão do Apple Saúde para cada tipo de dados (pedida da primeira vez)',
  'Apple Home didn’t give me your home. Allow Sidekick under Settings → Privacy & Security → HomeKit, and check the home is set up in the Home app.':
    'O Apple Casa não me deu a tua casa. Permite o Sidekick em Definições → Privacidade e segurança → HomeKit e verifica se a casa está configurada na app Casa.',
  'Apple Home refused that.': 'O Apple Casa recusou isso.',
  'Ask me, allow, or Wi-Fi only.': 'Perguntar-me, permitir ou só Wi-Fi.',
  'Audio for listening back (about 7 MB an hour of speech).':
    'Áudio para ouvir de novo (cerca de 7 MB por hora de fala).',
  'Back up to Google Drive': 'Cópia de segurança no Google Drive',
  'Battery, storage and phone status': 'Bateria, armazenamento e estado do telefone',
  'Battery, storage, memory, what is switched on (Bluetooth, Wi-Fi, sound, display), steps and screen time when you ask; read or copy the clipboard; ring the phone when you can’t find it.':
    'Bateria, armazenamento, memória, o que está ligado (Bluetooth, Wi-Fi, som, ecrã), passos e tempo de ecrã quando perguntas; ler ou copiar a área de transferência; fazer tocar o telefone quando não o encontras.',
  'Calendar permission (asked the first time)': 'Permissão da agenda (pedida da primeira vez)',
  'Call someone after you tap Call.': 'Liga a alguém depois de tocares em Ligar.',
  'Call straight away (no dialler step)': 'Ligar logo (sem passar pelo marcador)',
  'Camera frames remembered each second.': 'Fotogramas da câmara memorizados a cada segundo.',
  'Camera, headphone or phone microphone.': 'Microfone da câmara, dos auriculares ou do telefone.',
  'Captions need a newer version of the app.':
    'As legendas precisam de uma versão mais recente da aplicação.',
  'Save, change and delete contacts (you confirm each one)':
    'Guardar, alterar e apagar contactos (confirmas cada um)',
  'Contacts permission (asked the first time)': 'Permissão dos contactos (pedida da primeira vez)',
  'Control playback': 'Controlar a reprodução',
  'Copy all your data to a folder you choose.':
    'Copia todos os teus dados para uma pasta à tua escolha.',
  'Delete what Sidekick learned of how you sound; it learns it again from your next questions.':
    'Apaga o que o Sidekick aprendeu sobre a tua voz; volta a aprender com as tuas próximas perguntas.',
  'Delete what was read from your photos; it is read again, newest first.':
    'Apaga o que foi lido das tuas fotos; é lido de novo, começando pelas mais recentes.',
  'Do Not Disturb': 'Não incomodar',
  'Do Not Disturb access and "Modify system settings" (asked the first time)':
    'Acesso a «Não incomodar» e «Modificar definições do sistema» (pedido da primeira vez)',
  'Download better AI models on Wi-Fi while charging and switch automatically.':
    'Descarrega melhores modelos de IA por Wi-Fi durante o carregamento e muda automaticamente.',
  'Email (Gmail)': 'E-mail (Gmail)',
  Event: 'Evento',
  'Events you ask for: added after a 5 s countdown, at once, or ask first (messages, emails and calls always wait for your tap).':
    'Eventos que pedes: adicionados após uma contagem de 5 s, de imediato ou a perguntar primeiro (mensagens, e-mails e chamadas esperam sempre pelo teu toque).',
  'Every remembered position and the town names on memories.':
    'Cada posição memorizada e os nomes de localidades nas memórias.',
  'Everything from the last few minutes or hours, or from between two times.':
    'Tudo dos últimos minutos ou horas, ou entre dois momentos.',
  'Everything from the last hour.': 'Tudo da última hora.',
  'Everything from today.': 'Tudo de hoje.',
  'Everything kept from notes, folders, calendar, contacts or notifications.':
    'Tudo o que foi guardado de notas, pastas, agenda, contactos ou notificações.',
  'Face ID or the iPhone’s passcode to open Sidekick.':
    'Face ID ou o código do iPhone para abrir o Sidekick.',
  'Face, fingerprint or the phone’s PIN to open Sidekick.':
    'Rosto, impressão digital ou o PIN do telefone para abrir o Sidekick.',
  'Find my phone (rings for 30 s)': 'Encontrar o meu telefone (toca durante 30 s)',
  'Find numbers and email addresses for the people you name, and change or delete a contact after you confirm.':
    'Encontra números e endereços de e-mail das pessoas que nomeias, e altera ou apaga um contacto depois de confirmares.',
  'Find photos and screenshots by what they show and the words in them.':
    'Encontra fotos e capturas de ecrã pelo que mostram e pelas palavras que contêm.',
  'Frees 0.7 GB; pictures already made stay.': 'Liberta 0,7 GB; as imagens já criadas ficam.',
  'Google Tasks': 'Google Tasks',
  'Google could not be reached. Check the internet and try again.':
    'Não foi possível contactar o Google. Verifica a internet e tenta novamente.',
  'Google does not recognise this build of Sidekick (its app name and signing key are not registered for Google sign-in), so it cannot connect. Builds from the store can.':
    'O Google não reconhece esta versão do Sidekick (o nome da aplicação e a chave de assinatura não estão registados para o início de sessão Google), por isso não se consegue ligar. As versões da loja conseguem.',
  'Google sign-in failed, so it stays off.':
    'O início de sessão Google falhou, por isso fica desligado.',
  'Google sign-in is not available on this phone.':
    'O início de sessão Google não está disponível neste telefone.',
  'Google sign-in is not set up in this build.':
    'O início de sessão Google não está configurado nesta versão.',
  'Google sign-in was cancelled, so it stays off.':
    'O início de sessão Google foi cancelado, por isso fica desligado.',
  'Headphones or the phone speaker.': 'Auriculares ou o altifalante do telefone.',
  Health: 'Saúde',
  'Health Connect, and its permission for each kind of data (asked the first time)':
    'Health Connect e a sua permissão para cada tipo de dados (pedida da primeira vez)',
  'Higher reads small text better but answers more slowly.':
    'Mais alto lê melhor texto pequeno, mas responde mais devagar.',
  'How fast answers are spoken, 50% to 200%.':
    'A rapidez com que as respostas são ditas, de 50% a 200%.',
  'I couldn’t reach Apple Home. Open the Home app and check the home and its hub (Apple TV or HomePod) are online.':
    'Não consegui contactar o Apple Casa. Abre a app Casa e verifica se a casa e o seu hub (Apple TV ou HomePod) estão online.',
  'I couldn’t reach your Home Assistant box. Check that the phone is on your home Wi-Fi and the address in Settings → Connections → Smart home is right.':
    'Não consegui contactar a tua box Home Assistant. Verifica se o telefone está no Wi-Fi de casa e se o endereço em Definições → Ligações → Casa inteligente está correto.',
  'In driving and walking mode, say who is calling and answer or decline when you say so.':
    'No modo conduzir e caminhar, diz quem está a ligar e atende ou rejeita quando o dizes.',
  'Keep photos you ask about, so later questions can look again.':
    'Guarda as fotos sobre as quais perguntas, para que perguntas posteriores as possam rever.',
  'Keep the text of other apps’ notifications.':
    'Guarda o texto das notificações de outras aplicações.',
  'Keep transcripts of what is said around you while listening.':
    'Guarda transcrições do que é dito à tua volta enquanto ouve.',
  'Keep your Sidekick to-dos and reminders in step with Google Tasks, both ways.':
    'Mantém as tuas tarefas e lembretes do Sidekick em sincronia com o Google Tasks, nos dois sentidos.',
  'Keep your Sidekick to-dos and reminders in step with Google Tasks, both ways. Sends only the to-do titles, dates and done state.':
    'Mantém as tuas tarefas e lembretes do Sidekick em sincronia com o Google Tasks, nos dois sentidos. Só são enviados os títulos, as datas e o estado de concluído.',
  'Languages whose speech model is kept for interpreting.':
    'Línguas cujo modelo de voz é mantido para interpretar.',
  'Lets Sidekick add, read, tick off, change and delete reminders in the iPhone’s Reminders app; asked the first time you need it.':
    'Permite ao Sidekick adicionar, ler, riscar, alterar e apagar lembretes na app Lembretes do iPhone; pedido da primeira vez que for preciso.',
  'Lets Sidekick change a contact’s number, email, name or company and delete a contact, each only after you confirm on a card; asked the first time you need it.':
    'Permite ao Sidekick alterar o número, e-mail, nome ou empresa de um contacto e apagar um contacto, sempre só depois de confirmares num cartão; pedido da primeira vez que for preciso.',
  'Lets Sidekick change the screen brightness when you ask.':
    'Permite ao Sidekick alterar o brilho do ecrã quando lhe pedes.',
  'Lets Sidekick find and show your photos when you ask.':
    'Permite ao Sidekick encontrar e mostrar as tuas fotos quando lhe pedes.',
  'Lets Sidekick find the number or email of a person you name.':
    'Permite ao Sidekick encontrar o número ou e-mail de uma pessoa que nomeias.',
  'Lets Sidekick read and answer your messages and control music.':
    'Permite ao Sidekick ler e responder às tuas mensagens e controlar a música.',
  'Lets Sidekick read your calendar and change events after you confirm.':
    'Permite ao Sidekick ler a tua agenda e alterar eventos depois de confirmares.',
  'Lets Sidekick say where you are and what is near.':
    'Permite ao Sidekick dizer onde estás e o que há por perto.',
  'Lets Sidekick see how long each app was open, for screen time.':
    'Permite ao Sidekick ver durante quanto tempo cada aplicação esteve aberta, para o tempo de ecrã.',
  'Lets Sidekick show reminders and answers that were waiting.':
    'Permite ao Sidekick mostrar lembretes e respostas que estavam à espera.',
  'Lets Sidekick start a call itself, after you confirm on a card.':
    'Permite ao Sidekick iniciar uma chamada por si, depois de confirmares num cartão.',
  'Lets Sidekick switch Do Not Disturb on and off when you ask.':
    'Permite ao Sidekick ligar e desligar «Não incomodar» quando lhe pedes.',
  'Listen is on: it keeps what it usually keeps. These captions are not saved unless you tap Keep.':
    'A escuta está ligada: guarda o que costuma guardar. Estas legendas não são guardadas a menos que toques em Manter.',
  'Listening pauses every day between the start and end times.':
    'A escuta fica em pausa todos os dias entre as horas de início e de fim.',
  'Location track, named places and parking, kept on the phone.':
    'Percurso de localização, lugares com nome e estacionamento, guardados no telefone.',
  'Look things up on Wikipedia and DuckDuckGo (sends only the question).':
    'Pesquisa na Wikipédia e no DuckDuckGo (só envia a pergunta).',
  'Look up contacts': 'Procurar contactos',
  'Make Sidekick the assistant this phone opens, in place of the built-in one.':
    'Faz do Sidekick o assistente que este telefone abre, em vez do integrado.',
  'Maps and directions': 'Mapas e direções',
  'Media & Apple Music (asked the first time)': 'Multimédia e Apple Music (pedido da primeira vez)',
  'Media & Apple Music, for songs in your music library (asked the first time)':
    'Multimédia e Apple Music, para músicas da tua biblioteca de música (pedido da primeira vez)',
  Messages: 'Mensagens',
  'Microphone permission is needed for captions.':
    'São precisas permissões de microfone para as legendas.',
  'Microphone permission is needed for captions. Android won’t ask again: allow it in the phone’s settings.':
    'São precisas permissões de microfone para as legendas. O Android não volta a perguntar: permite nas definições do telefone.',
  'Minutes away before the lock asks again.': 'Minutos ausente antes de o bloqueio voltar a pedir.',
  'Motion & Fitness for steps (asked the first time)':
    'Movimento e Fitness para os passos (pedido da primeira vez)',
  'Music and media': 'Música e multimédia',
  'No photo reading on battery below this level.':
    'Sem leitura de fotos com bateria abaixo deste nível.',
  'Not possible on iPhone: Apple doesn’t allow it': 'Não é possível no iPhone: a Apple não permite',
  'Notes of each conversation heard with Listen on.':
    'Notas de cada conversa ouvida com a escuta ligada.',
  'Notes you type for Sidekick to remember.': 'Notas que escreves para o Sidekick se lembrar.',
  'Nothing to subtitle.': 'Nada para legendar.',
  'Notification access for reading and replying': 'Acesso às notificações para ler e responder',
  'Older memories are deleted automatically.':
    'As memórias mais antigas são apagadas automaticamente.',
  'Only keep other people’s speech after they agree; Automatic follows the local law.':
    'Guardar a fala de outras pessoas só depois de concordarem; Automático segue a lei local.',
  'Open Sidekick on screen, then try again.': 'Abre o Sidekick no ecrã e tenta novamente.',
  'Open Wi-Fi, Bluetooth, data and airplane switches':
    'Abrir os interruptores de Wi-Fi, Bluetooth, dados e modo de avião',
  'Open apps by name': 'Abrir aplicações pelo nome',
  'Open apps, torch, each volume, the ringer, Do Not Disturb, brightness, auto-rotate, the screen timeout, and "play X on Spotify".':
    'Abre aplicações, lanterna, cada volume, o toque, «Não incomodar», brilho, rotação automática, o tempo limite do ecrã e «toca X no Spotify».',
  'Open apps, torch, each volume, the ringer, Do Not Disturb, brightness, auto-rotate, the screen timeout, and "play X on Spotify". Wi-Fi, Bluetooth, mobile data and airplane mode open their switch: Android doesn’t let apps flip them.':
    'Abre aplicações, lanterna, cada volume, o toque, «Não incomodar», brilho, rotação automática, o tempo limite do ecrã e «toca X no Spotify». Wi-Fi, Bluetooth, dados móveis e modo de avião abrem o seu interruptor: o Android não deixa as aplicações alterá-los.',
  'Open directions': 'Abrir direções',
  'Open the common apps by name, the torch and the screen brightness, and "play X on Spotify" or "on YouTube": the app opens at the search, and a song from your music library plays at once. iPhone lets apps change nothing else of the phone or see which apps are installed; asked for another switch, Sidekick says where it is.':
    'Abre as aplicações comuns pelo nome, a lanterna e o brilho do ecrã, e «toca X no Spotify» ou «no YouTube»: a aplicação abre na pesquisa e uma música da tua biblioteca de música toca logo. O iPhone não deixa as aplicações alterar mais nada no telefone nem ver quais as aplicações instaladas; se pedires outro interruptor, o Sidekick diz onde está.',
  'Order a ride (Uber with the destination set; Bolt, Lyft, FREENOW open ready), navigate with Waze, and search YouTube, Spotify, Amazon, the Play Store, Maps or the web.':
    'Pede uma boleia (Uber com o destino definido; Bolt, Lyft, FREENOW abrem prontos), navega com o Waze e pesquisa no YouTube, Spotify, Amazon, Play Store, Mapas ou na web.',
  'Order a ride (Uber with the destination set; Bolt, Lyft, FREENOW open ready), navigate with Waze, and search YouTube, Spotify, Amazon, the Play Store, Maps or the web. You finish in that app.':
    'Pede uma boleia (Uber com o destino definido; Bolt, Lyft, FREENOW abrem prontos), navega com o Waze e pesquisa no YouTube, Spotify, Amazon, Play Store, Mapas ou na web. Terminas nessa aplicação.',
  'Order a ride (Uber with the destination set; Lyft opens ready), navigate with Waze, and search YouTube, Spotify, Amazon, Maps or the web.':
    'Pede uma boleia (Uber com o destino definido; Lyft abre pronto), navega com o Waze e pesquisa no YouTube, Spotify, Amazon, Mapas ou na web.',
  'Order a ride (Uber with the destination set; Lyft opens ready), navigate with Waze, and search YouTube, Spotify, Amazon, Maps or the web. You finish in that app.':
    'Pede uma boleia (Uber com o destino definido; Lyft abre pronto), navega com o Waze e pesquisa no YouTube, Spotify, Amazon, Mapas ou na web. Terminas nessa aplicação.',
  'Other apps': 'Outras aplicações',
  'Phone controls': 'Controlos do telefone',
  'Phone info': 'Informações do telefone',
  'Phone permission for straight-away calls (asked the first time)':
    'Permissão de telefone para chamadas imediatas (pedida da primeira vez)',
  'Photos you take in Sidekick also go to the phone’s own photos.':
    'As fotos que tiras no Sidekick vão também para as fotos do telefone.',
  'Physical activity for steps and Usage access for screen time (asked the first time)':
    'Atividade física para os passos e acesso de utilização para o tempo de ecrã (pedidos da primeira vez)',
  'Pick which photos Sidekick may see (the phone’s own picker opens).':
    'Escolhe que fotos o Sidekick pode ver (abre-se o seletor do telefone).',
  "Play from your music library, and play, pause, skip and say what's playing in Apple's Music app.":
    'Toca da tua biblioteca de música, e toca, pausa, avança e diz o que está a tocar na app Música da Apple.',
  "Play from your music library, and play, pause, skip and say what's playing in Apple's Music app. Other apps can't be controlled on iPhone.":
    'Toca da tua biblioteca de música, e toca, pausa, avança e diz o que está a tocar na app Música da Apple. Não é possível controlar outras aplicações no iPhone.',
  'Play songs, albums and podcasts by name': 'Tocar músicas, álbuns e podcasts pelo nome',
  "Play, pause, skip, jump ahead or back, and tell you what's playing.":
    'Toca, pausa, avança, salta para a frente ou para trás e diz-te o que está a tocar.',
  'Propose to-dos, events and reminders from what is said (each waits for approval).':
    'Propõe tarefas, eventos e lembretes a partir do que é dito (cada um aguarda aprovação).',
  'RSS or Atom feeds (https) read for news questions.':
    'Feeds RSS ou Atom (https) lidos para perguntas sobre notícias.',
  'Read a message aloud and wait for yes before it sends.':
    'Lê uma mensagem em voz alta e espera por um sim antes de a enviar.',
  'Read and copy the clipboard': 'Ler e copiar a área de transferência',
  'Read documents, spreadsheets and PDFs in folders and files you pick.':
    'Lê documentos, folhas de cálculo e PDF em pastas e ficheiros que escolheres.',
  'Read health data when asked': 'Ler dados de saúde quando pedido',
  'Read my calendar': 'Ler a minha agenda',
  'Read new messages as they arrive.': 'Lê as novas mensagens à medida que chegam.',
  'Read new messages when asked': 'Ler novas mensagens quando pedido',
  'Read new photos a little at a time on battery too (off: only while charging).':
    'Lê fotos novas aos poucos também com bateria (desligado: só a carregar).',
  'Read notifications when asked': 'Ler notificações quando pedido',
  'Read texts and send them directly (when Sidekick is your assistant)':
    'Ler SMS e enviá-los diretamente (quando o Sidekick é o teu assistente)',
  'Read your notifications to you when you ask.': 'Lê-te as notificações quando pedes.',
  'Read your notifications to you when you ask. Nothing is kept unless you turn on the memory source.':
    'Lê-te as notificações quando pedes. Nada é guardado a menos que ligues a fonte de memória.',
  'Read, search and draft mail in your own mailbox (IMAP and SMTP); Android only.':
    'Lê, pesquisa e redige correio na tua própria caixa (IMAP e SMTP); só Android.',
  'Reads what this phone plays, on the phone; nothing is saved unless you tap Keep. Calls, and apps that block capture (most paid video and music apps), stay silent here. Use split screen to watch while you read.':
    'Lê o que este telefone reproduz, no telefone; nada é guardado a menos que toques em Manter. As chamadas e as aplicações que bloqueiam a captura (a maioria das aplicações de vídeo e música pagas) ficam silenciosas aqui. Usa o ecrã dividido para ver enquanto lês.',
  'Recent frames looked at for a question.': 'Imagens recentes vistas para uma pergunta.',
  'Recommended for this phone, or a fixed model.':
    'Recomendado para este telefone, ou um modelo fixo.',
  Reminder: 'Lembrete',
  'Reply from Sidekick (through the notification)':
    'Responder a partir do Sidekick (através da notificação)',
  Rides: 'Boleias',
  'Rolling camera video (about 0.5 GB an hour).':
    'Vídeo contínuo da câmara (cerca de 0,5 GB por hora).',
  'Run my automations by name': 'Executar as minhas automatizações pelo nome',
  'Run your own Tasker tasks by name.': 'Executa as tuas próprias tarefas do Tasker pelo nome.',
  'Run your own shortcuts from the Shortcuts app by name.':
    'Executa os teus próprios atalhos da app Atalhos pelo nome.',
  'Say answers out loud.': 'Diz as respostas em voz alta.',
  'Say what is about to be added and wait for yes.':
    'Diz o que vai ser adicionado e espera por um sim.',
  "Say what's playing": 'Dizer o que está a tocar',
  'Screen brightness, rotation and timeout': 'Brilho, rotação e tempo limite do ecrã',
  'Screen time per app': 'Tempo de ecrã por aplicação',
  'Search and Waze': 'Pesquisa e Waze',
  'Send emails from Sidekick': 'Enviar e-mails a partir do Sidekick',
  'Send emails you approve from your Gmail account.':
    'Envia e-mails que aprovas a partir da tua conta Gmail.',
  'Send emails you approve from your Gmail account. Sidekick cannot read your mail.':
    'Envia e-mails que aprovas a partir da tua conta Gmail. O Sidekick não consegue ler o teu correio.',
  'Set alarms and timers': 'Definir alarmes e temporizadores',
  'Set alarms and timers in your Clock app.': 'Define alarmes e temporizadores na tua app Relógio.',
  'Show what is said on the main screen while listening (display only).':
    'Mostra o que é dito no ecrã principal durante a escuta (apenas visualização).',
  'Shown here only. Nothing is saved unless you tap Keep.':
    'Mostrado apenas aqui. Nada é guardado a menos que toques em Manter.',
  'Sign in with Google': 'Iniciar sessão com o Google',
  'Sign in with Google the first time you send':
    'Iniciar sessão com o Google na primeira vez que enviares',
  'Small app fixes on Wi-Fi, without an App Store update.':
    'Pequenas correções da aplicação por Wi-Fi, sem atualização da App Store.',
  'Small app updates on Wi-Fi; off means the app never contacts Expo.':
    'Pequenas atualizações da aplicação por Wi-Fi; desligado significa que a aplicação nunca contacta o Expo.',
  'Space left free for the phone.': 'Espaço deixado livre para o telefone.',
  'Speech Recognition permission is needed for captions.':
    'É precisa a permissão de reconhecimento de voz para as legendas.',
  'Speech models are not downloaded yet.': 'Os modelos de voz ainda não foram descarregados.',
  'Spoken answers, read-back and bigger buttons when driving or walking.':
    'Respostas faladas, leitura de volta e botões maiores ao conduzir ou caminhar.',
  'Spoken answers, read-back and bigger buttons.':
    'Respostas faladas, leitura de volta e botões maiores.',
  'Start directions in your maps app.': 'Inicia as direções na tua app de mapas.',
  'Steps (from the phone’s step counter)': 'Passos (do contador de passos do telefone)',
  'Still frames from the camera.': 'Imagens fixas da câmara.',
  'Stop reading new photos and files for now.': 'Parar por agora de ler novas fotos e ficheiros.',
  'Subtitles for playing audio need Android 10 or later.':
    'As legendas para o áudio em reprodução precisam do Android 10 ou posterior.',
  'Subtitles for what the phone is playing need Android 10 or later. Live captions can show what the microphone hears instead.':
    'As legendas do que o telefone reproduz precisam do Android 10 ou posterior. As legendas em direto podem mostrar, em vez disso, o que o microfone ouve.',
  'Subtitles: {from} → {to}': 'Legendas: {from} → {to}',
  'Subtitles: {name}': 'Legendas: {name}',
  'Suggest saving facts about health, beliefs, sexuality, politics or money.':
    'Sugere guardar factos sobre saúde, crenças, sexualidade, política ou dinheiro.',
  'Suggest the local language when you are in another country, and get it on Wi-Fi.':
    'Sugere a língua local quando estás noutro país e obtém-na por Wi-Fi.',
  'Switch lights, heating and other devices through Apple Home (iPhone) or your own Home Assistant box on your Wi-Fi.':
    'Controla luzes, aquecimento e outros dispositivos através do Apple Casa (iPhone) ou da tua própria box Home Assistant no teu Wi-Fi.',
  'Sync with Google Tasks': 'Sincronizar com o Google Tasks',
  'Tasker, with Preferences → Misc → Allow External Access turned on':
    'Tasker, com Preferências → Diversos → Permitir acesso externo ativado',
  'Tell me with a notification when a task finishes or needs me while Sidekick is not open.':
    'Avisa-me com uma notificação quando uma tarefa terminar ou precisar de mim enquanto o Sidekick não estiver aberto.',
  'That address answered, but not as Home Assistant. Check the address in Settings → Connections → Smart home.':
    'Esse endereço respondeu, mas não como Home Assistant. Verifica o endereço em Definições → Ligações → Casa inteligente.',
  'The address and access token of your Home Assistant box; entered on the Smart home page.':
    'O endereço e o token de acesso da tua box Home Assistant; introduzidos na página Casa inteligente.',
  'The language of the app’s text and of answers; Recommended follows the phone.':
    'A língua dos textos da aplicação e das respostas; Recomendado segue o telefone.',
  'The live camera keeps remembering with the screen off.':
    'A câmara em direto continua a memorizar com o ecrã desligado.',
  'The natural voice or the phone’s own voice.': 'A voz natural ou a voz do próprio telefone.',
  'The optional 0.7 GB model for making pictures; its terms are shown first.':
    'O modelo opcional de 0,7 GB para criar imagens; os seus termos são mostrados primeiro.',
  'The servers, user name and app password of your mailbox; entered on the Mail page.':
    'Os servidores, o nome de utilizador e a palavra-passe de aplicação da tua caixa de correio; introduzidos na página Correio.',
  'The small pictures that stay after stills are deleted.':
    'As imagens pequenas que ficam depois de as imagens fixas serem apagadas.',
  'The {language} speech model isn’t on this phone yet. Open the interpreter for {language} once to download it, then come back.':
    'O modelo de voz de {language} ainda não está neste telefone. Abre uma vez o intérprete de {language} para o descarregar e depois volta.',
  'Things Sidekick does by itself; pause, resume or delete one by name.':
    'Coisas que o Sidekick faz por si; pausa, retoma ou apaga uma pelo nome.',
  'Time each chip again on the next question and use the fastest.':
    'Mede cada chip de novo na pergunta seguinte e usa o mais rápido.',
  'To-do': 'Tarefa',
  Torch: 'Lanterna',
  'Use memories but save nothing until you leave it (or restart).':
    'Usa as memórias mas não guarda nada até saíres (ou reiniciares).',
  'Volume and ringer': 'Volume e toque',
  'What you say to start a question.': 'O que dizes para começar uma pergunta.',
  'WhatsApp, Messages, Telegram, Signal: read new messages, reply from the chat, start new conversations.':
    'WhatsApp, Mensagens, Telegram, Signal: lê novas mensagens, responde a partir da conversa, inicia novas conversas.',
  'When listening pauses (24-hour time).': 'Quando a escuta fica em pausa (formato de 24 horas).',
  'When listening starts again (24-hour time).': 'Quando a escuta recomeça (formato de 24 horas).',
  'Where new notes are kept: in Sidekick, or handed to a notes app on your phone.':
    'Onde as novas notas são guardadas: no Sidekick ou entregues a uma app de notas do teu telefone.',
  'Where new reminders and to-dos are kept: Sidekick’s own list, or the iPhone’s Reminders app.':
    'Onde os novos lembretes e tarefas são guardados: a lista própria do Sidekick ou a app Lembretes do iPhone.',
  'Where the phone was while Sidekick was open, kept on the phone.':
    'Onde o telefone esteve enquanto o Sidekick estava aberto, guardado no telefone.',
  'Which side of the phone films.': 'Que lado do telefone filma.',
  'Who called and missed calls (when Sidekick is your assistant)':
    'Quem ligou e chamadas perdidas (quando o Sidekick é o teu assistente)',
  'With other people: nothing around you is transcribed or kept.':
    'Com outras pessoas: nada à tua volta é transcrito ou guardado.',
  'Write new messages (opens the app ready to send)':
    'Escrever novas mensagens (abre a aplicação pronta para enviar)',
  'Write what each stored frame shows while idle, so later questions work.':
    'Escreve o que cada imagem guardada mostra enquanto está inativo, para que perguntas posteriores funcionem.',
  'Your Home Assistant box refused that.': 'A tua box Home Assistant recusou isso.',
  'Your Home Assistant box refused the access token. Make a new long-lived access token there and enter it in Settings → Connections → Smart home.':
    'A tua box Home Assistant recusou o token de acesso. Cria lá um novo token de acesso de longa duração e introduz em Definições → Ligações → Casa inteligente.',
  'Your automations': 'As tuas automatizações',
  today: 'hoje',
  tomorrow: 'amanhã',
  yesterday: 'ontem',
  'Search the web': 'Pesquisar na web',
  'Ask Sidekick about this page': 'Perguntar ao Sidekick sobre esta página',
  'Tap a result and I will read it for you.': 'Toca num resultado e eu leio-o por ti.',
  'Reading this page for your question…': 'A ler esta página para a tua pergunta…',
  'This page asks for a check. You can complete it here yourself, or close this window and carry on without the web answer.':
    'Esta página pede uma verificação. Podes concluí-la aqui tu mesmo, ou fechar esta janela e continuar sem a resposta da web.',
  'This page asks for a check. Go back and open another result.':
    'Esta página pede uma verificação. Volta atrás e abre outro resultado.',
  'Your question about this page': 'A tua pergunta sobre esta página',
  'Sidekick reads a page only when you tap this, on your phone.':
    'O Sidekick só lê uma página quando tocas aqui, no teu telemóvel.',
  'There is nothing to open.': 'Não há nada para abrir.',
  'There is nothing to read on this page. Open another page.':
    'Não há nada para ler nesta página. Abre outra página.',
  'I could not read this page. Try again, or open another.':
    'Não consegui ler esta página. Tenta de novo ou abre outra.',
  Back: 'Voltar',
  Forward: 'Avançar',
  Reload: 'Recarregar',
  Loading: 'A carregar',
  'Open in your browser': 'Abrir no teu navegador',
  'Working hours': 'Horário de trabalho',
  'Working hours start': 'Início do horário de trabalho',
  'Working hours end': 'Fim do horário de trabalho',
  'Free time in your calendar is looked for within these hours on weekdays.':
    'O tempo livre no calendário é procurado dentro deste horário nos dias úteis.',
  'When your working day starts (24-hour time).':
    'Quando começa o seu dia de trabalho (formato de 24 horas).',
  'When your working day ends (24-hour time).':
    'Quando termina o seu dia de trabalho (formato de 24 horas).',
  'Call from {name}': 'Chamada de {name}',
  'Someone is calling': 'Alguém está a ligar',
  'Say who’s calling': 'Dizer quem está a ligar',
  'Says the caller’s name aloud when the phone rings, never during another call.':
    'Diz em voz alta o nome de quem liga quando o telefone toca, nunca durante outra chamada.',
  'Picture credit: {credit}. Opens its page': 'Crédito da imagem: {credit}. Abre a sua página',
  'Picture: {title}': 'Imagem: {title}',
  'Pictures in answers': 'Imagens nas respostas',
  'Show the picture of the Wikipedia article an answer used, with its author and licence (Online lookup on; off saves data).':
    'Mostra a imagem do artigo da Wikipédia usado numa resposta, com o autor e a licença (pesquisa online ligada; desligado poupa dados).',
  'The live camera is off, so I can’t see anything right now. Tap the camera button to take a photo, or switch Seeing on in Context (top right), then ask again.':
    'A câmera ao vivo está desligada, então não consigo ver nada agora. Toque no botão da câmera para tirar uma foto, ou ative “Visão” em “Contexto” (no canto superior direito), e pergunte de novo.',
  'Switch Seeing on in Context (top right) to turn the camera on.':
    'Ative “Visão” em “Contexto” (no canto superior direito) para ligar a câmera.',
  'Switch Seeing on in Context (top right) so I can see.':
    'Ative “Visão” em “Contexto” (no canto superior direito) para que eu possa ver.',
  'On iPhone the live camera works while Sidekick is open: switch Seeing on in Context (top right), then ask what it sees or ask it to watch for something. iPhone apps can’t film in the background, so nothing is recorded while it is closed and there is no video; what the camera saw while open is kept as pictures in your memory (not while Off the record). A photo you take is kept if Remember photos is on.':
    'No iPhone, a câmera ao vivo funciona enquanto o Sidekick está aberto: ative “Visão” em “Contexto” (no canto superior direito) e pergunte o que ela vê ou peça para ficar de olho em algo. Os apps do iPhone não podem filmar em segundo plano, então nada é gravado enquanto ele está fechado e não há vídeo; o que a câmera viu com o app aberto fica como imagens na sua memória (não com “Confidencial”). Uma foto que você tira é mantida se “Lembrar fotos” estiver ativado.',
  'This iPhone has too little memory to watch with the camera while I answer. Ask what I see instead, with Seeing on in Context.':
    'Este iPhone tem pouca memória para ficar de olho com a câmera enquanto respondo. Pergunte o que eu vejo, com “Visão” ativado em “Contexto”.',
  'I won’t help find where a private person lives, or other private details about someone. I haven’t searched for it.':
    'Não ajudo a descobrir onde mora uma pessoa física nem outros dados privados de alguém. Não pesquisei nada.',
  'I couldn’t check that search, so I haven’t sent it. Please ask again.':
    'Não consegui verificar essa pesquisa, por isso não a enviei. Pergunta outra vez.',
  'That isn’t saved on this phone, and it isn’t something the web would have, so I haven’t searched for it.':
    'Isso não está guardado neste telefone e não é algo que esteja na internet, por isso não pesquisei.',
  'Saved on this phone: “{note}”': 'Guardado neste telefone: “{note}”',
  'I won’t search for that.': 'Não vou pesquisar isso.',
  'For well-known people, I could answer with the Wikipedia download in Settings → Offline knowledge.':
    'Sobre pessoas conhecidas, poderia responder com o download da Wikipédia em Configurações → Conhecimento offline.',
  '{name} is in your contacts, with no address saved.':
    '{name} está nos seus contatos, mas sem endereço salvo.',
  'It won’t go back by itself at {time}. Switch it back yourself, or ask me for a reminder.':
    'Não vai voltar sozinho às {time}. Mude de volta você mesmo ou me peça um lembrete.',
  'Your phone hides what some notifications say from me ({apps}). Open the app to read them.':
    'O celular esconde de mim o que algumas notificações dizem ({apps}). Abra o app para ler.',
  'every day': 'todos os dias',
  'Monday to Friday': 'de segunda a sexta',
  'every month': 'todos os meses',
  'every year': 'todos os anos',
  'every month on day {n}': 'todos os meses, no dia {n}',
  'every week: {day}': 'todas as semanas: {day}',
  'first {when}': 'a primeira vez {when}',
  'Sends {when}': 'Envio: {when}',
  'Set up this routine?': 'Configurar esta rotina?',
  'until {when}': 'até {when}',
  '(or its last day)': '(ou no último dia)',
  'no day or time, so I won’t remind you': 'sem dia nem hora, por isso não vou lembrar',
  'This version of Sidekick can’t see your call history.':
    'Esta versão do Sidekick não consegue ver o seu histórico de chamadas.',
  'With notification access, under Settings → Connections → Notifications, I can read out missed-call notifications. Your Phone app has the full list.':
    'Com acesso às notificações (Configurações → Conexões → Notificações), posso ler as notificações de chamadas perdidas. A lista completa está na app Telefone.',
  'I see no notification from your phone app that answers this. Your Phone app has the full list.':
    'Não vejo nenhuma notificação da app de telefone que responda a isto. A lista completa está na app Telefone.',
  'Your phone app’s notifications show:': 'As notificações da app de telefone mostram:',
  'This version of Sidekick can’t see your call history, so I can’t tell who rang last. Tell me who to call.':
    'Esta versão do Sidekick não consegue ver o seu histórico de chamadas, por isso não sei quem ligou por último. Diga-me a quem ligar.',
  'Sidekick can get things wrong. Check anything important.':
    'O Sidekick pode errar. Confira tudo o que for importante.',
};

export default table;
