/** Spanish. English text → its translation; see ../index.ts. Kept in the order of the English text. */
const table: Record<string, string> = {
  'Here is the picture.': 'Aquí está la imagen.',
  'No alarm is set.': 'No hay ninguna alarma puesta.',
  'The download has stalled. Sidekick keeps trying.':
    'La descarga se ha detenido. Sidekick sigue intentándolo.',
  'To set one, say the time.': 'Para poner una, di la hora.',
  'I didn’t do that: nothing was set, sent or changed. Try saying it another way.':
    'No lo he hecho: no se ha configurado, enviado ni cambiado nada. Prueba a decirlo de otra manera.',
  'Nothing was set, sent or changed.': 'No se ha configurado, enviado ni cambiado nada.',
  'About the answer before:': 'Sobre la respuesta anterior:',
  'Correction: your camera’s memory has pictures, and I didn’t look at them for this answer. Ask what the camera saw and I will.':
    'Corrección: la memoria de la cámara tiene imágenes y no las he mirado para esta respuesta. Pregunta qué vio la cámara y las miraré.',
  'Correction: I didn’t do that. Nothing was set, sent or changed.':
    'Corrección: no lo he hecho. No se ha configurado, enviado ni cambiado nada.',
  '1. Here, send a backup straight to the new phone with Quick Share, AirDrop or a cable. Sidekick uploads nothing; the file only goes online if you pick an online app.':
    '1. Aquí, envía una copia directamente al teléfono nuevo con Quick Share, AirDrop o un cable. Sidekick no sube nada; el archivo solo pasa por Internet si eliges una app en línea.',
  '2. On the new phone, install Sidekick and finish its set-up.':
    '2. En el teléfono nuevo, instala Sidekick y termina su configuración.',
  '3. There, save the received file to Files, use “Restore from a file” below, and type your passphrase. It works between Android and iPhone.':
    '3. Allí, guarda el archivo recibido en Archivos, usa «Restaurar desde un archivo» más abajo y escribe tu frase de contraseña. Funciona entre Android y iPhone.',
  '3. There, share the received file to Sidekick, or use “Restore from a file” below, and type your passphrase. It works between Android and iPhone.':
    '3. Allí, comparte el archivo recibido con Sidekick, o usa «Restaurar desde un archivo» más abajo, y escribe tu frase de contraseña. Funciona entre Android y iPhone.',
  'A backup is one encrypted file with your chat, memories, people and their voices, facts, notes, reminders, routines, settings, photos and audio. Messages waiting to send are in it too: after a restore each one is a draft, sent only if you tap Send. It needs no account.':
    'Una copia de seguridad es un solo archivo cifrado con tu chat, recuerdos, personas y sus voces, datos, notas, recordatorios, rutinas, ajustes, fotos y audio. También incluye los mensajes pendientes de enviar: tras restaurar, cada uno es un borrador que solo se envía si tocas Enviar. No necesita cuenta.',
  'The export is not encrypted. Voiceprints, passwords, keys and sign-ins are not in it.':
    'La exportación no está cifrada. No incluye huellas de voz, contraseñas, claves ni inicios de sesión.',
  'Google Drive backup waits until you set a passphrase. Nothing is uploaded without one.':
    'La copia en Google Drive espera a que definas una frase de contraseña. Sin ella no se sube nada.',
  'Delete the older backups that are not encrypted?': '¿Eliminar las copias antiguas sin cifrar?',
  'They are deleted from your Google Drive for good. The app can’t restore them; on a computer they can still be opened and read.':
    'Se eliminan de tu Google Drive para siempre. La app no puede restaurarlas; en un ordenador todavía se pueden abrir y leer.',
  'Deleted from Google Drive.': 'Eliminadas de Google Drive.',
  'Not all of them could be deleted. Try again, or delete them in Drive.':
    'No se pudieron eliminar todas. Inténtalo de nuevo o elimínalas en Drive.',
  'A backup needs a passphrase: only encrypted backups go to Google Drive. Until you set one, nothing is uploaded.':
    'Una copia necesita una frase de contraseña: a Google Drive solo van copias cifradas. Hasta que la definas, no se sube nada.',
  'Write the passphrase down. If you forget it, nobody can recover it and the backups can’t be opened.':
    'Anota la frase de contraseña. Si la olvidas, nadie puede recuperarla y las copias no se podrán abrir.',
  'Set a passphrase': 'Definir una frase de contraseña',
  'Backups from before are still in your Google Drive, not encrypted. They stay there unless you delete them.':
    'Las copias anteriores siguen en tu Google Drive, sin cifrar. Se quedan ahí si no las eliminas.',
  'Delete the older backups': 'Eliminar las copias antiguas',
  'An encrypted backup of everything, to your Google Drive.':
    'Una copia cifrada de todo en tu Google Drive.',
  'Save an encrypted backup to your Google Drive, under a passphrase you choose. Sidekick can only see the backup files it made.':
    'Guarda una copia cifrada en tu Google Drive, con una frase de contraseña que eliges tú. Sidekick solo puede ver los archivos de copia que creó.',
  'Save an encrypted backup to your Google Drive, under a passphrase you choose.':
    'Guarda una copia cifrada en tu Google Drive, con una frase de contraseña que eliges tú.',
  'This was waiting to send when your backup was made. It has not been sent.':
    'Este mensaje estaba pendiente de enviar cuando se hizo la copia de seguridad. No se ha enviado.',
  'A passphrase is set. It is kept in this phone’s secure keystore so backups can be made without typing it; a restore always asks for it.':
    'Hay una frase de contraseña definida. Se guarda en el almacén seguro de este teléfono para hacer copias sin escribirla; al restaurar siempre se pide.',
  'AI model': 'Modelo de IA',
  About: 'Acerca de',
  'About Sidekick': 'Acerca de Sidekick',
  'About them': 'Sobre esta persona',
  'About you': 'Sobre ti',
  'Add a routine': 'Añadir una rutina',
  'Adding calendar events': 'Añadir eventos al calendario',
  Advanced: 'Avanzado',
  'Alarms and timers: Set alarms and timers':
    'Alarmas y temporizadores: Poner alarmas y temporizadores',
  'Also save photos I take to the phone’s gallery':
    'Guardar también mis fotos en la galería del teléfono',
  'Always allow for this': 'Permitir siempre para esto',
  'Always allowed': 'Siempre permitido',
  'Read without a card each time. Remove one to be asked again.':
    'Se lee sin tarjeta cada vez. Quita uno para que se vuelva a preguntar.',
  'Ask again before reading {source}': 'Volver a preguntar antes de leer {source}',
  'Always keep free for the phone': 'Dejar siempre libre para el teléfono',
  'Answer calls by voice': 'Responder llamadas por voz',
  'App lock': 'Bloqueo de la app',
  'App lock asks again': 'El bloqueo vuelve a pedir',
  'Apps Sidekick can use': 'Apps que Sidekick puede usar',
  'Ask Sidekick': 'Pregunta a Sidekick',
  'Ask about it': 'Pregunta sobre esto',
  'Ask about “{subject}”': 'Pregunta sobre «{subject}»',
  'Asked of them': 'Lo que se les preguntó',
  Assistant: 'Asistente',
  'At least {count} characters; several words are best. Write it down: without it a backup can’t be opened, and nobody can reset it.':
    'Al menos {count} caracteres; varias palabras es lo mejor. Apúntala: sin ella no se puede abrir una copia, y nadie puede restablecerla.',
  'Attach a file': 'Adjuntar un archivo',
  'Auto-pause': 'Pausa automática',
  'Back up': 'Hacer copia',
  'Back up to Google Drive now': 'Hacer copia en Google Drive ahora',
  Backup: 'Copia de seguridad',
  'Backup and restore': 'Copia de seguridad y restauración',
  'Better models': 'Mejores modelos',
  Calendar: 'Calendario',
  'Calendar permission': 'Permiso de calendario',
  'Calendar: Add and change events': 'Calendario: Añadir y cambiar eventos',
  'Calendar: Read my calendar': 'Calendario: Leer mi calendario',
  Camera: 'Cámara',
  'Camera & audio': 'Cámara y audio',
  'Camera memory': 'Memoria de la cámara',
  Cancel: 'Cancelar',
  'Change passphrase': 'Cambiar la frase de contraseña',
  'Choose a folder for the backup…': 'Elige una carpeta para la copia…',
  'Choose a model': 'Elegir un modelo',
  'Choose the backup file…': 'Elige el archivo de copia…',
  'Choose which photos': 'Elegir qué fotos',
  'Close camera': 'Cerrar la cámara',
  'Close the answer': 'Cerrar la respuesta',
  'Collecting your data…': 'Reuniendo tus datos…',
  Connection: 'Conexión',
  Connections: 'Conexiones',
  'Consent mode': 'Modo de consentimiento',
  Contacts: 'Contactos',
  'Contacts permission': 'Permiso de contactos',
  'Contacts: Answer about birthdays': 'Contactos: Responder sobre cumpleaños',
  'Contacts: Save, change and delete contacts (you confirm each one)':
    'Contactos: Guardar, cambiar y eliminar contactos (confirmas cada uno)',
  'Contacts: Look up contacts': 'Contactos: Buscar contactos',
  'Conversation notes': 'Notas de conversación',
  'Delete everything': 'Eliminar todo',
  'Delete location history': 'Eliminar el historial de ubicaciones',
  'Delete one source': 'Eliminar una fuente',
  'Delete the last hour': 'Eliminar la última hora',
  'Delete the picture model': 'Eliminar el modelo de imágenes',
  'Delete today': 'Eliminar lo de hoy',
  'Describe camera frames': 'Describir imágenes de la cámara',
  'Do Not Disturb access': 'Acceso a No molestar',
  Download: 'Descargar',
  'Download the picture model': 'Descargar el modelo de imágenes',
  Downloaded: 'Descargado',
  'Downloading from Google Drive…': 'Descargando de Google Drive…',
  Downloads: 'Descargas',
  'Draft text': 'Texto del borrador',
  'Draw pictures on this phone.': 'Dibuja imágenes en este teléfono.',
  'Driving and walking mode': 'Modo conducción y paseo',
  'Email (Gmail): Send emails from Sidekick': 'Correo (Gmail): Enviar correos desde Sidekick',
  'Encrypting… keep Sidekick open.': 'Cifrando… mantén Sidekick abierto.',
  'Exact reminder and routine times': 'Horas exactas de recordatorios y rutinas',
  'Export everything': 'Exportar todo',
  Feedback: 'Comentarios',
  'Folders and files': 'Carpetas y archivos',
  Forecast: 'Previsión',
  'Forget my voice': 'Olvidar mi voz',
  'Forget passphrase on this phone': 'Olvidar la frase de contraseña en este teléfono',
  'Frames per question': 'Imágenes por pregunta',
  'Frames per second': 'Imágenes por segundo',
  'Get quick fixes': 'Recibir correcciones rápidas',
  'Google Drive backup': 'Copia en Google Drive',
  'Google Drive backup: Back up to Google Drive':
    'Copia en Google Drive: Hacer copia en Google Drive',
  'Google Tasks: Sync with Google Tasks': 'Google Tasks: Sincronizar con Google Tasks',
  'Got it': 'Entendido',
  'Hands-free': 'Manos libres',
  'Health: Read health data when asked': 'Salud: Leer datos de salud cuando lo pida',
  'Home-screen widget': 'Widget de la pantalla de inicio',
  'How Sidekick talks, listens and answers.': 'Cómo habla, escucha y responde Sidekick.',
  'Image detail': 'Detalle de imagen',
  'Inputs and outputs': 'Entradas y salidas',
  'Instructions only': 'Solo instrucciones',
  'Interpreter languages': 'Idiomas del intérprete',
  Keep: 'Conservar',
  'Keep camera stills for': 'Conservar imágenes de la cámara durante',
  'Keep conversation audio for': 'Conservar el audio de conversaciones durante',
  'Low-power camera': 'Cámara de bajo consumo',
  'Keep filming when the phone is locked': 'Seguir grabando con el teléfono bloqueado',
  'Keep memories for': 'Conservar recuerdos durante',
  'Keep periods': 'Periodos de conservación',
  'Keep video for': 'Conservar el vídeo durante',
  Language: 'Idioma',
  Languages: 'Idiomas',
  'Offline knowledge': 'Conocimiento sin conexión',
  'Wikipedia, travel guides, a dictionary and places on this phone, for answers without internet.':
    'Wikipedia, guías de viaje, un diccionario y lugares en este teléfono, para respuestas sin internet.',
  'Language packs': 'Paquetes de idiomas',
  'Language packs when travelling': 'Paquetes de idiomas al viajar',
  'Languages Sidekick can speak and hear without internet.':
    'Idiomas que Sidekick puede hablar y entender sin internet.',
  'Languages your iPhone can speak and hear without internet.':
    'Idiomas que tu iPhone puede hablar y entender sin internet.',
  'When you travel': 'Cuando viajas',
  'Large downloads on mobile data': 'Descargas grandes con datos móviles',
  Licences: 'Licencias',
  'Live camera on. Tap to stop.': 'Cámara en directo activada. Toca para parar.',
  'Live conversation notes': 'Notas de conversación en directo',
  Location: 'Ubicación',
  'Looking in Google Drive…': 'Buscando en Google Drive…',
  'Lowest battery for reading': 'Batería mínima para leer',
  'Make pictures': 'Crear imágenes',
  'Maps and directions: Open directions': 'Mapas e indicaciones: Abrir indicaciones',
  'Measure the AI chip again': 'Medir de nuevo el chip de IA',
  Memory: 'Memoria',
  'Messages: Read new messages when asked': 'Mensajes: Leer mensajes nuevos cuando lo pida',
  'Messages: Read texts and send them directly (when Sidekick is your assistant)':
    'Mensajes: Leer SMS y enviarlos directamente (cuando Sidekick es tu asistente)',
  'Messages: Reply from Sidekick (through the notification)':
    'Mensajes: Responder desde Sidekick (mediante la notificación)',
  'Messages: Write new messages (opens the app ready to send)':
    'Mensajes: Escribir mensajes nuevos (abre la app lista para enviar)',
  Microphone: 'Micrófono',
  Model: 'Modelo',
  'Modify system settings': 'Modificar ajustes del sistema',
  'Move to a new phone': 'Pasar a un teléfono nuevo',
  'Music and media: Control playback': 'Música y multimedia: Controlar la reproducción',
  "Music and media: Say what's playing": 'Música y multimedia: Decir qué está sonando',
  'Mute this answer': 'Silenciar esta respuesta',
  Name: 'Nombre',
  'News feeds': 'Fuentes de noticias',
  'Next version': 'Versión siguiente',
  'No encrypted backups in Google Drive yet. Backups made before a passphrase was set can’t be restored in the app.':
    'Aún no hay copias cifradas en Google Drive. Las copias hechas antes de definir la frase de contraseña no se pueden restaurar en la app.',
  'Not in it: the AI models (they download again), video, sign-ins, the location history and the places you named (a memory still says where it was made), and the folders you picked for Phone search (pick them again after a restore).':
    'No incluye: los modelos de IA (se descargan de nuevo), el vídeo, los inicios de sesión, el historial de ubicaciones ni los lugares a los que pusiste nombre (cada recuerdo sigue diciendo dónde se creó), ni las carpetas elegidas para la búsqueda en el teléfono (elígelas de nuevo tras restaurar).',
  'Not now': 'Ahora no',
  'Not on iPhone yet.': 'Aún no en iPhone.',
  Note: 'Nota',
  Notes: 'Notas',
  'Notes and recaps': 'Notas y resúmenes',
  'Notification access': 'Acceso a notificaciones',
  Notifications: 'Notificaciones',
  'Notifications: Read notifications when asked':
    'Notificaciones: Leer notificaciones cuando lo pida',
  'Off the record': 'Confidencial',
  'On this phone': 'En este teléfono',
  'Online lookup': 'Búsqueda en línea',
  'Open chat': 'Abrir el chat',
  'Opening and checking the backup…': 'Abriendo y comprobando la copia…',
  'Other apps: Rides': 'Otras apps: Viajes',
  'Other apps: Search and Waze': 'Otras apps: Búsqueda y Waze',
  Passphrase: 'Frase de contraseña',
  'Passphrase again': 'Frase de contraseña otra vez',
  'Passphrase of this backup': 'Frase de contraseña de esta copia',
  'Passphrase set. Write it down somewhere safe.':
    'Frase de contraseña definida. Apúntala en un lugar seguro.',
  'Pause reading': 'Pausar la lectura',
  People: 'Personas',
  'Permission to change contacts': 'Permiso para cambiar contactos',
  Person: 'Persona',
  'Phone assistant': 'Asistente del teléfono',
  'Phone calls: Call straight away (no dialler step)':
    'Llamadas: Llamar al instante (sin pasar por el marcador)',
  'Phone calls: Who called and missed calls (when Sidekick is your assistant)':
    'Llamadas: Quién llamó y llamadas perdidas (cuando Sidekick es tu asistente)',
  'Phone camera': 'Cámara del teléfono',
  'Phone controls: Do Not Disturb': 'Controles del teléfono: No molestar',
  'Phone controls: Open Wi-Fi, Bluetooth, data and airplane switches':
    'Controles del teléfono: Abrir los ajustes de Wi-Fi, Bluetooth, datos y modo avión',
  'Phone controls: Open apps by name': 'Controles del teléfono: Abrir apps por su nombre',
  'Phone controls: Play songs, albums and podcasts by name':
    'Controles del teléfono: Reproducir canciones, álbumes y pódcast por su nombre',
  'Phone controls: Screen brightness, rotation and timeout':
    'Controles del teléfono: Brillo de la pantalla, rotación y tiempo de espera',
  'Phone controls: Torch': 'Controles del teléfono: Linterna',
  'Phone controls: Volume and ringer': 'Controles del teléfono: Volumen y timbre',
  'Phone features': 'Funciones del teléfono',
  'Phone info: Battery, storage and phone status':
    'Información del teléfono: Batería, almacenamiento y estado del teléfono',
  'Phone info: Find my phone (rings for 30 s)':
    'Información del teléfono: Encontrar mi teléfono (suena 30 s)',
  'Phone info: Read and copy the clipboard':
    'Información del teléfono: Leer y copiar el portapapeles',
  'Phone info: Screen time per app': 'Información del teléfono: Tiempo de pantalla por app',
  'Phone info: Steps (from the phone’s step counter)':
    'Información del teléfono: Pasos (del contador de pasos del teléfono)',
  'Phone search': 'Búsqueda en el teléfono',
  Photo: 'Foto',
  'Photo folders': 'Carpetas de fotos',
  Photos: 'Fotos',
  'Photos you ask about.': 'Fotos sobre las que preguntas.',
  'Photos, folders and files Sidekick may search.':
    'Fotos, carpetas y archivos en los que Sidekick puede buscar.',
  'Pick a part': 'Elegir una parte',
  'Picked files': 'Archivos elegidos',
  'Picked folders': 'Carpetas elegidas',
  'Places where listening pauses': 'Lugares donde la escucha se pausa',
  'Previous version': 'Versión anterior',
  Privacy: 'Privacidad',
  'Privacy policy': 'Política de privacidad',
  'Quick Settings tile': 'Mosaico de Ajustes rápidos',
  'Quick ways to ask': 'Formas rápidas de preguntar',
  'Quiet hours': 'Horas de silencio',
  'Quiet hours end': 'Fin de las horas de silencio',
  'Quiet hours start': 'Inicio de las horas de silencio',
  'Read aloud': 'Leer en voz alta',
  'Read back before sending': 'Leer antes de enviar',
  'Read new messages aloud': 'Leer en voz alta los mensajes nuevos',
  'Read photos on battery': 'Leer fotos con batería',
  Reading: 'Lectura',
  'Recent conversations': 'Conversaciones recientes',
  Recommended: 'Recomendado',
  'Remember conversations': 'Recordar conversaciones',
  'Remember photos': 'Recordar fotos',
  'Remember where I was': 'Recordar dónde estuve',
  Reminders: 'Recordatorios',
  'Reminders permission': 'Permiso de recordatorios',
  'Remove screenshot': 'Quitar la captura de pantalla',
  'Remove the photo index': 'Eliminar el índice de fotos',
  'Replace in the app': 'Reemplazar en la app',
  'Replace what is on this phone?': '¿Reemplazar lo que hay en este teléfono?',
  Reset: 'Restablecer',
  Restore: 'Restaurar',
  'Restore from Google Drive': 'Restaurar desde Google Drive',
  'Restore from a file': 'Restaurar desde un archivo',
  'Restore this backup': 'Restaurar esta copia',
  'Restored {rows} items and {files} files. Restarting Sidekick…':
    'Se restauraron {rows} elementos y {files} archivos. Reiniciando Sidekick…',
  'Restored {rows} items and 1 file. Restarting Sidekick…':
    'Se restauraron {rows} elementos y 1 archivo. Reiniciando Sidekick…',
  'Restored. Close Sidekick and open it again to see your data.':
    'Restaurado. Cierra Sidekick y ábrelo de nuevo para ver tus datos.',
  'Restoring replaces the chat, memories, people, notes, reminders and settings Sidekick holds on this phone with the backup. This can’t be undone.':
    'Restaurar reemplaza el chat, los recuerdos, las personas, las notas, los recordatorios y los ajustes que Sidekick guarda en este teléfono por los de la copia. No se puede deshacer.',
  'Restoring replaces what Sidekick holds on this phone with the backup, then restarts Sidekick. Backups from an older version of the app can be restored.':
    'Restaurar reemplaza lo que Sidekick guarda en este teléfono por la copia y luego reinicia Sidekick. Se pueden restaurar copias de una versión anterior de la app.',
  'Restoring…': 'Restaurando…',
  Retry: 'Reintentar',
  Routines: 'Rutinas',
  Save: 'Guardar',
  'Save a backup file': 'Guardar un archivo de copia',
  'Save sheet': 'Guardar hoja',
  Saved: 'Guardado',
  'Screenshot. Drag a box over the part to ask about.':
    'Captura de pantalla. Arrastra un recuadro sobre la parte que quieres consultar.',
  'Scroll to the latest message': 'Ir al último mensaje',
  'Search folders I choose': 'Buscar en las carpetas que elija',
  'Search my photos': 'Buscar en mis fotos',
  Send: 'Enviar',
  'Send a backup to another phone': 'Enviar una copia a otro teléfono',
  Sending: 'Envío',
  'Set a passphrase first.': 'Define primero una frase de contraseña.',
  'Set passphrase': 'Definir frase de contraseña',
  Settings: 'Ajustes',
  Share: 'Compartir',
  'Show conversation': 'Mostrar conversación',
  Sidekick: 'Sidekick',
  'Smart home': 'Hogar inteligente',
  'Smart home connection': 'Conexión con el hogar inteligente',
  Mail: 'Correo',
  'Mail connection': 'Conexión de correo',
  Sound: 'Sonido',
  'Speak answers': 'Decir las respuestas en voz alta',
  'Speech speed': 'Velocidad de la voz',
  Speed: 'Velocidad',
  'Speed test': 'Prueba de velocidad',
  Stop: 'Parar',
  'Stop asking about this': 'Dejar de preguntar sobre esto',
  'Stop dictating': 'Parar el dictado',
  'Stop listening by itself when I pause': 'Dejar de escuchar solo cuando hago una pausa',
  'Spoken answers off. Tap to turn on.': 'Respuestas habladas desactivadas. Toca para activarlas.',
  'Spoken answers on. Tap to mute.': 'Respuestas habladas activadas. Toca para silenciar.',
  'Stop speaking and mute answers': 'Dejar de hablar y silenciar las respuestas',
  'Show the whole answer': 'Mostrar la respuesta completa',
  'Stop reading aloud': 'Dejar de leer en voz alta',
  Storage: 'Almacenamiento',
  'Suggest follow-ups': 'Sugerir seguimientos',
  'Suggest private facts': 'Sugerir datos privados',
  'Take photo': 'Hacer foto',
  'Technical options most people never need.': 'Opciones técnicas que casi nadie necesita.',
  Terms: 'Condiciones',
  'That passphrase doesn’t open this backup. Check it and try again.':
    'Esa frase de contraseña no abre esta copia. Compruébala e inténtalo de nuevo.',
  'The backup file is damaged or incomplete. Nothing was changed.':
    'El archivo de copia está dañado o incompleto. No se cambió nada.',
  'The passphrase was removed from this phone. Earlier backups still need it.':
    'La frase de contraseña se quitó de este teléfono. Las copias anteriores la siguen necesitando.',
  'The phone couldn’t read or write the file. Nothing was changed.':
    'El teléfono no pudo leer o escribir el archivo. No se cambió nada.',
  'The phone’s apps Sidekick can use for you.':
    'Las apps del teléfono que Sidekick puede usar por ti.',
  'The two don’t match yet.': 'Las dos aún no coinciden.',
  'There is not enough free storage on the phone for this.':
    'No hay suficiente espacio libre en el teléfono para esto.',
  'Things Sidekick does by itself.': 'Lo que Sidekick hace por sí solo.',
  'This backup was made by a newer Sidekick. Update the app, then restore.':
    'Esta copia la hizo un Sidekick más nuevo. Actualiza la app y luego restaura.',
  'This file is not a Sidekick backup.': 'Este archivo no es una copia de Sidekick.',
  'This version of the app can’t do backups yet. Update Sidekick from the store.':
    'Esta versión de la app aún no puede hacer copias. Actualiza Sidekick desde la tienda.',
  Timeline: 'Cronología',
  'Try again': 'Intentar de nuevo',
  'Understand other languages around me': 'Entender otros idiomas a mi alrededor',
  'Usage access': 'Acceso a datos de uso',
  'Use this part': 'Usar esta parte',
  'Version, what’s new, privacy policy and feedback.':
    'Versión, novedades, política de privacidad y comentarios.',
  'Vibrate on send and listen': 'Vibrar al enviar y al escuchar',
  Voice: 'Voz',
  'Voice for answers': 'Voz para las respuestas',
  'Voice typing keyboard': 'Teclado de dictado por voz',
  'Wake word': 'Palabra de activación',
  'What Sidekick did': 'Lo que hizo Sidekick',
  'What Sidekick remembers about you.': 'Lo que Sidekick recuerda de ti.',
  'What is kept, what goes online, and deleting.':
    'Qué se guarda, qué va a Internet y cómo borrar.',
  'What the camera and microphone remember.': 'Lo que recuerdan la cámara y el micrófono.',
  'What this phone can and can’t do.': 'Lo que este teléfono puede y no puede hacer.',
  'What uses space and how long things are kept.':
    'Qué ocupa espacio y cuánto tiempo se guardan las cosas.',
  'What was said': 'Lo que se dijo',
  "What's new": 'Novedades',
  'Where notes go': 'Adónde van las notas',
  'Where reminders go': 'Adónde van los recordatorios',
  'You choose the folder. Keep the file somewhere other than this phone.':
    'Tú eliges la carpeta. Guarda el archivo en otro sitio además de este teléfono.',
  'Your automations: Run my automations by name':
    'Tus automatizaciones: Ejecutar mis automatizaciones por su nombre',
  'Your data': 'Tus datos',
  'Your data sources': 'Tus fuentes de datos',
  'Your own search server': 'Tu propio servidor de búsqueda',
  'Ask before using other apps': 'Preguntar antes de usar otras apps',
  'Keep small pictures for': 'Conservar las imágenes pequeñas durante',
  'Location permission': 'Permiso de ubicación',
  'Notifications permission': 'Permiso de notificaciones',
  'Permission to start calls': 'Permiso para iniciar llamadas',
  'Photos permission': 'Permiso de fotos',
  'Apps Sidekick may read': 'Apps que Sidekick puede leer',
  'Stop filming': 'Dejar de grabar',
  'Delete a stretch of time': 'Borrar un periodo de tiempo',
  '{n} s': '{n} s',
  '{n} min': '{n} min',
  'About {time}': 'Unos {time}',
  'Finding it on your phone': 'Buscando en el teléfono',
  Writing: 'Escribiendo',
  'Looking it up': 'Consultando',
  'Working it out': 'Calculando',
  'Setting it up': 'Configurando',
  'Working on it': 'En marcha',
  'Waiting for its turn': 'Esperando su turno',
  'Needs you': 'Te necesita',
  'Done in {time}': 'Hecho en {time}',
  'Stopped when the app closed': 'Se detuvo al cerrar la app',
  'Could not finish': 'No se pudo terminar',
  Stopped: 'Detenido',
  'A step did not work': 'Un paso no funcionó',
  'Switching to your chat…': 'Cambiando a tu chat…',
  'Finishing a task step, then answering…': 'Termino un paso de la tarea y luego respondo…',
  'Run again': 'Ejecutar de nuevo',
  Done: 'Hecho',
  Failed: 'Con error',
  Running: 'En curso',
  Tasks: 'Tareas',
  'Nothing running. Ask for something with several steps and it runs here.':
    'Nada en marcha. Pide algo con varios pasos y se hará aquí.',
  'Notify me about tasks': 'Avisarme de las tareas',
  'Tasks, {n} open': 'Tareas, {n} abiertas',
  'Draft ready': 'Borrador listo',
  'Could be downloaded': 'Se podría descargar',
  'Voice chat': 'Chat de voz',
  'Stop voice chat': 'Detener el chat de voz',
  'Voice chat: listening': 'Chat de voz: escuchando',
  Mute: 'Silenciar',
  Unmute: 'Activar sonido',
  'Voice chat: muted': 'Chat de voz: silenciado',
  'Voice chat: speaking': 'Chat de voz: hablando',
  'Voice chat: thinking': 'Chat de voz: pensando',
  'Talk back and forth: I listen, answer out loud and listen again':
    'Hablar en ambos sentidos: escucho, respondo en voz alta y vuelvo a escuchar',
  'Opens the camera full screen to take one photo':
    'Abre la cámara a pantalla completa para hacer una foto',
  Context: 'Contexto',
  'Context: hearing on, seeing off': 'Contexto: oído activado, vista desactivada',
  'Context: hearing off, seeing on': 'Contexto: oído desactivado, vista activada',
  'Context: hearing on, seeing on': 'Contexto: oído activado, vista activada',
  'Context: hearing off, seeing off': 'Contexto: oído desactivado, vista desactivada',
  'Context: seeing on': 'Contexto: vista activada',
  'Context: seeing off': 'Contexto: vista desactivada',
  'Context is how Sidekick understands what is going on around you.':
    'El contexto es cómo Sidekick entiende lo que ocurre a tu alrededor.',
  Hearing: 'Oído',
  'Listens for your wake word and remembers what is said around you.':
    'Escucha tu palabra de activación y recuerda lo que se dice a tu alrededor.',
  Seeing: 'Vista',
  'Looks through the camera and remembers what it sees.':
    'Mira por la cámara y recuerda lo que ve.',
  'All of it stays on this phone. Nothing is uploaded.':
    'Todo se queda en este teléfono. No se sube nada.',
  'Seeing is on: I keep looking through the camera and remember what I see, until you switch it off in Context. The camera at the bottom takes just one photo.':
    'La vista está activada: sigo mirando por la cámara y recuerdo lo que veo hasta que la desactives en Contexto. La cámara de abajo hace solo una foto.',
  More: 'Más',
  'Live captions': 'Subtítulos en vivo',
  'What Sidekick remembers: you, people, notes, timeline.':
    'Lo que Sidekick recuerda: tú, personas, notas, cronología.',
  'Subtitles of speech or phone sound on screen, right now. Not saved like Context.':
    'Subtítulos en pantalla del habla o del sonido del teléfono, ahora mismo. No se guardan como el contexto.',
  'Nothing in this chat is saved while it is on':
    'Mientras esté activado, no se guarda nada de este chat',
  'A recording is still being saved': 'Aún se está guardando una grabación',
  'Ask off the record': 'Preguntar fuera de registro',
  Close: 'Cerrar',
  'Go offline': 'Pasar a sin conexión',
  'Handing this to a task, about {time}.': 'Paso esto a una tarea, unos {time}.',
  Leave: 'Salir',
  'Leave off the record?': '¿Salir del modo fuera de registro?',
  'Leave voice chat?': '¿Salir del chat de voz?',
  'Off the record · {time}': 'Fuera de registro · {time}',
  'Off the record. Nothing here is saved.': 'Fuera de registro. Aquí no se guarda nada.',
  'Off the record: not saved, and gone when you leave':
    'Fuera de registro: no se guarda y desaparece al salir',
  'Online tasks are still running. Go offline and stop them?':
    'Aún hay tareas en línea en marcha. ¿Pasar a sin conexión y detenerlas?',
  'Opens the photos full screen': 'Abre las fotos a pantalla completa',
  'Opens the task': 'Abre la tarea',
  'Photo {n} of {total}': 'Foto {n} de {total}',
  'Something is still running here. Leaving ends this chat and nothing from it is kept.':
    'Aún hay algo en marcha aquí. Al salir termina este chat y no se conserva nada.',
  Task: 'Tarea',
  'Task: {name}': 'Tarea: {name}',
  'The answer being given will stop.': 'Se detendrá la respuesta en curso.',
  'Turn off': 'Desactivar',
  'Turning Context off now can cut it short. Turn it off anyway?':
    'Si desactivas Contexto ahora, la grabación puede cortarse. ¿Desactivarlo igualmente?',
  '{n} photos': '{n} fotos',
  'Delete this moment': 'Eliminar este momento',
  'Not this one': 'Este no',
  Brightness: 'Brillo',
  'Choose from the gallery': 'Elegir de la galería',
  'Flash off': 'Flash apagado',
  'Flash on': 'Flash activado',
  'Flash when it is dark': 'Flash si hay poca luz',
  'Grid lines': 'Cuadrícula',
  Light: 'Linterna',
  'Photo mode': 'Modo foto',
  'Recording {time}': 'Grabando {time}',
  Retake: 'Repetir',
  'Self-timer off': 'Temporizador desactivado',
  'Self-timer {n} seconds': 'Temporizador de {n} segundos',
  'Start filming': 'Empezar a grabar',
  'Telephoto camera': 'Teleobjetivo',
  'The photo waits for you to use it or retake it. Hold to save it to memory with a voice note instead.':
    'La foto espera a que la uses o la repitas. Mantén pulsado para guardarla en la memoria con una nota de voz.',
  'The photo you took': 'La foto tomada',
  'Use photo': 'Usar foto',
  'Use the back camera': 'Usar la cámara trasera',
  'Use the front camera': 'Usar la cámara frontal',
  Video: 'Vídeo',
  'Video mode': 'Modo vídeo',
  'Wide camera': 'Cámara gran angular',
  'Zoom {zoom}': 'Zoom {zoom}',
  'Drag a box over the part you want to ask about.':
    'Arrastra un recuadro sobre la parte que quieres preguntar.',
  'Let Sidekick read the text on your screen?':
    '¿Permitir que Sidekick lea el texto de tu pantalla?',
  'Sidekick uses Android’s Accessibility service to read the text shown on your screen, including text from other apps, such as messages, web pages and emails, when you ask it a question like “what’s on my screen?” or “summarise this”. It does this only when you ask. It does not tap, type or change anything in other apps, and it does not take screenshots with this service.':
    'Sidekick usa el servicio de accesibilidad de Android para leer el texto que se muestra en tu pantalla, también el de otras aplicaciones, como mensajes, páginas web y correos, cuando le haces una pregunta como «¿qué hay en mi pantalla?» o «resume esto». Solo lo hace cuando se lo pides. No toca, escribe ni cambia nada en otras aplicaciones, y este servicio no hace capturas de pantalla.',
  'The text is read and answered on your phone by Sidekick’s on-device model. It is not sent to us or to anyone else, and Sidekick has no servers. It is kept only until you close the answer (up to 2 hours for “recent screens”; you can clear it any time). Some apps hide their text from every app that is not a screen reader; Sidekick will not see that. You can exclude apps in Settings, and switch this off any time in Android’s Accessibility settings.':
    'El texto lo lee y responde en tu teléfono el modelo de Sidekick. No se envía a nosotros ni a nadie, y Sidekick no tiene servidores. Solo se guarda hasta que cierras la respuesta (hasta 2 horas para «pantallas recientes»; puedes borrarlo cuando quieras). Algunas aplicaciones ocultan su texto a cualquier aplicación que no sea un lector de pantalla; Sidekick no lo verá. Puedes excluir aplicaciones en Ajustes y desactivar esto cuando quieras en los ajustes de accesibilidad de Android.',
  'This is not an accessibility tool. Android will warn that the service can “see what’s on your screen”. That is correct: it can see it, and this is the only way Sidekick uses that access.':
    'Esto no es una herramienta de accesibilidad. Android avisará de que el servicio puede «ver lo que hay en tu pantalla». Es correcto: puede verlo, y esta es la única forma en que Sidekick usa ese acceso.',
  'Agree and continue': 'Aceptar y continuar',
  'Let Sidekick remember what you see on screen?':
    '¿Permitir que Sidekick recuerde lo que ves en pantalla?',
  'Sidekick can also remember the text you see in apps, so you can search it later (“what did Sam say about the book?”). While this is on, it reads the text of each screen you look at, not only when you ask. It keeps it on this phone, encrypted, for 7 days (you choose), skips password fields and the apps you exclude, and deletes it when you tell it to.':
    'Sidekick también puede recordar el texto que ves en las aplicaciones, para que lo busques más tarde («¿qué dijo Sam del libro?»). Mientras esté activado, lee el texto de cada pantalla que miras, no solo cuando preguntas. Lo guarda en este teléfono, cifrado, durante 7 días (tú eliges), omite los campos de contraseña y las aplicaciones que excluyas, y lo borra cuando se lo pidas.',
  'It is not included in backups or in Export everything unless you turn that on. Nothing is sent anywhere. This is off until you agree below.':
    'No se incluye en las copias de seguridad ni en «Exportar todo» a menos que lo actives. No se envía a ninguna parte. Está desactivado hasta que aceptes abajo.',
  'Turn it on in Android': 'Actívalo en Android',
  'Android opens its Accessibility settings. Find Sidekick (under Downloaded apps or Installed apps), turn it on and confirm. Android will warn you; that is the warning explained on the last screen.':
    'Android abre sus ajustes de accesibilidad. Busca Sidekick (en «Aplicaciones descargadas» o «Aplicaciones instaladas»), actívalo y confirma. Android te avisará; es el aviso que se explicó en la pantalla anterior.',
  'Open Android settings': 'Abrir los ajustes de Android',
  'Reading {n} of {m}': 'Leyendo {n} de {m}',
  'Back a bit': 'Un poco atrás',
  'Resume reading aloud': 'Reanudar la lectura en voz alta',
  'Pause reading aloud': 'Pausar la lectura en voz alta',
  'Skip ahead': 'Saltar adelante',
  'Remember this': 'Recordar esto',
  Erase: 'Borrar',
  'There is no photo to erase from. Ask Sidekick about a photo, then tap “Brush over it”.':
    'No hay ninguna foto para borrar. Pregunta a Sidekick por una foto y toca «Brush over it».',
  '1 day': '1 día',
  '1 download takes about {size} on this phone. {free} is free.':
    '1 descarga ocupa unos {size} en este teléfono. Hay {free} libres.',
  '1 memory': '1 recuerdo',
  '1 screen kept.': '1 pantalla guardada.',
  'A note needs some words.': 'Una nota necesita algo de texto.',
  'A one-time download of {size}; you can leave the app while it runs.':
    'Una descarga única de {size}; puedes salir de la app mientras se descarga.',
  'About 1 minute left': 'Queda aproximadamente 1 minuto',
  'About {h} h {m} min left': 'Quedan aproximadamente {h} h {m} min',
  'About {n} minutes left': 'Quedan aproximadamente {n} minutos',
  'Action items are offered as follow-ups in Memory › To-dos; nothing is used until you approve it.':
    'Las tareas se ofrecen como seguimientos en Memoria › Tareas pendientes; nada se usa hasta que lo apruebes.',
  Add: 'Añadir',
  'Add Documents': 'Añadir Documentos',
  'Add Quick Settings tile': 'Añadir el icono a Ajustes rápidos',
  'Add a time for this reminder first.': 'Primero añade una hora para este recordatorio.',
  'Add an app (package name)': 'Añadir una app (nombre del paquete)',
  'Add another folder': 'Añadir otra carpeta',
  'Add another photo folder': 'Añadir otra carpeta de fotos',
  'Add camera photos': 'Añadir fotos de la cámara',
  'Add feed': 'Añadir canal',
  'Add files': 'Añadir archivos',
  'Add files from Downloads': 'Añadir archivos de Descargas',
  'Add home-screen widget': 'Añadir widget a la pantalla de inicio',
  'Add one in Settings › Accessibility › Spoken Content › Voices.':
    'Añade una en Ajustes › Accesibilidad › Contenido hablado › Voces.',
  'Add screenshots': 'Añadir capturas de pantalla',
  'Address of your Home Assistant box': 'Dirección de tu caja de Home Assistant',
  'Adds this routine': 'Añade esta rutina',
  'Agree and download ({size} GB)': 'Aceptar y descargar ({size} GB)',
  'Agreed to notes: what they say is remembered.': 'Aceptó las notas: se recuerda lo que dice.',
  Allow: 'Permitir',
  'Allow exact reminder times': 'Permitir horas exactas de recordatorio',
  'Allow location': 'Permitir la ubicación',
  'Allow only some photos': 'Permitir solo algunas fotos',
  'Allow the rest': 'Permitir el resto',
  'Allow ticked': 'Permitir las marcadas',
  'Allow {name}': 'Permitir {name}',
  'Allow “Sidekick memory” in the phone’s settings':
    'Permitir «Memoria de Sidekick» en los ajustes del teléfono',
  Allowed: 'Permitido',
  'An assistant that sees and hears what you do, remembers it, and answers questions about it.':
    'Un asistente que ve y oye lo que haces, lo recuerda y responde preguntas sobre ello.',
  'An assistant you ask by voice or text. Show it a photo or tell it something, and it remembers and answers questions about it.':
    'Un asistente al que preguntas por voz o texto. Enséñale una foto o cuéntale algo y lo recordará y responderá preguntas sobre ello.',
  'Anything to remember about {name}': 'Algo que recordar sobre {name}',
  'Apple Home is blocked for Sidekick: allow it under Settings → Privacy & Security → HomeKit.':
    'Apple Home está bloqueado para Sidekick: permítelo en Ajustes → Privacidad y seguridad → HomeKit.',
  'Apple Home: the first time you ask, iPhone asks whether Sidekick may use your home. Commands go from this iPhone to your accessories through Apple Home and nowhere else.':
    'Apple Home: la primera vez, el iPhone pregunta si Sidekick puede usar tu hogar. Las órdenes van de este iPhone a tus accesorios a través de Apple Home y a ningún otro sitio.',
  Approve: 'Aprobar',
  'Apps that are never read': 'Apps que nunca se leen',
  'Ask Sidekick to draw something and it makes the picture on this phone.':
    'Pide a Sidekick que dibuje algo y crea la imagen en este teléfono.',
  'Ask about this': 'Preguntar sobre esto',
  'Ask about, summarise or translate what is on your screen, from the tile, widget or voice':
    'Pregunta, resume o traduce lo que hay en tu pantalla, desde el icono, el widget o por voz',
  'Ask “what’s on my screen?”, “summarise this” or “translate this”, pull out dates, addresses and tracking numbers, have a reply drafted, or hear a page read aloud, from the Read my screen tile, the widget or by voice, without making Sidekick your phone’s assistant. It only reads: it never taps, types or changes anything in other apps, takes no screenshots, and nothing leaves your phone.':
    'Pregunta «¿qué hay en mi pantalla?», «resume esto» o «traduce esto», extrae fechas, direcciones y números de seguimiento, pide que redacte una respuesta o escucha una página en voz alta, desde el icono Leer mi pantalla, el widget o por voz, sin hacer de Sidekick el asistente de tu teléfono. Solo lee: nunca toca, escribe ni cambia nada en otras apps, no hace capturas de pantalla y nada sale de tu teléfono.',
  'Audio no longer kept': 'Audio ya no guardado',
  Available: 'Disponible',
  'Back 5 seconds': 'Retroceder 5 segundos',
  'Back to moment': 'Volver al momento',
  'Back up now': 'Hacer copia ahora',
  'Backed up to Google Drive.': 'Copia hecha en Google Drive.',
  'Backing up…': 'Haciendo copia…',
  'Backup failed; see the chat.': 'La copia falló; mira el chat.',
  'Being tracked': 'En seguimiento',
  'Brush over what to remove, a little wider than it, then tap Erase.':
    'Pinta sobre lo que quieres quitar, un poco más ancho, y toca Borrar.',
  'By downloading you agree to the terms below.': 'Al descargar aceptas los términos de abajo.',
  'Calendar permission was not given.': 'No se dio permiso para el calendario.',
  'Captions could not start.': 'No se pudieron iniciar los subtítulos.',
  'Checking…': 'Comprobando…',
  'Choose a folder for the export…': 'Elige una carpeta para la exportación…',
  'Choose a screenshot': 'Elegir una captura de pantalla',
  'Choose in the screen that opened, then come back.':
    'Elige en la pantalla que se abrió y vuelve.',
  'Close captions': 'Cerrar subtítulos',
  'Close this tip': 'Cerrar este consejo',
  'Connected. Smart home is on.': 'Conectado. El hogar inteligente está activado.',
  'Contacts permission was not given.': 'No se dio permiso para los contactos.',
  'Contrast: high': 'Contraste: alto',
  'Contrast: normal': 'Contraste: normal',
  'Couldn’t keep that.': 'No se pudo guardar eso.',
  'Couldn’t open settings.': 'No se pudieron abrir los ajustes.',
  'Couldn’t open the calendar.': 'No se pudo abrir el calendario.',
  'Couldn’t open the photo.': 'No se pudo abrir la foto.',
  'Couldn’t open the picker.': 'No se pudo abrir el selector.',
  'Couldn’t read that time': 'No se pudo leer esa hora',
  Delete: 'Eliminar',
  'Delete all': 'Eliminar todo',
  'Delete all screen memories': 'Eliminar todos los recuerdos de pantalla',
  'Delete all screen memories?': '¿Eliminar todos los recuerdos de pantalla?',
  'Delete memory': 'Eliminar recuerdo',
  'Delete this note': 'Eliminar esta nota',
  'Delete this place?': '¿Eliminar este lugar?',
  'Delete this row': 'Eliminar esta fila',
  'Delete {name}': 'Eliminar {name}',
  'Delete {name} and everything they said': 'Eliminar a {name} y todo lo que dijo',
  'Delete {name}?': '¿Eliminar a {name}?',
  Dismiss: 'Descartar',
  'Done speaking': 'Terminé de hablar',
  'Done: if it isn’t right, undo or brush a bit wider.':
    'Listo: si no queda bien, deshaz o pinta un poco más ancho.',
  'Download now': 'Descargar ahora',
  'Download progress': 'Progreso de la descarga',
  'Download {size} now on mobile data, or wait for Wi-Fi?':
    '¿Descargar {size} ahora con datos móviles o esperar al Wi-Fi?',
  'Downloading the picture model': 'Descargando el modelo de imágenes',
  'Downloading {name}': 'Descargando {name}',
  'Due {when}': 'Vence {when}',
  'Each chip is timed on your next question.': 'Cada chip se mide con tu próxima pregunta.',
  Edit: 'Editar',
  Email: 'Correo',
  'English ⇄ {name}': 'Inglés ⇄ {name}',
  'Erase more': 'Borrar más',
  'Every weekday at 8am brief me': 'Cada día laborable a las 8 resúmeme el día',
  'Everything Sidekick did for you, newest first. Nothing is kept here while you are off the record.':
    'Todo lo que Sidekick hizo por ti, lo más reciente primero. No se guarda nada aquí mientras estés en modo confidencial.',
  'Everything works with no internet, even in airplane mode. Only web search goes online, and only if you turn it on.':
    'Todo funciona sin internet, incluso en modo avión. Solo la búsqueda web usa internet, y solo si la activas.',
  'Export everything first': 'Exportar todo primero',
  '1 file could not be read and is not in it.': '1 archivo no se pudo leer y no está incluido.',
  '{n} files could not be read and are not in it.':
    '{n} archivos no se pudieron leer y no están incluidos.',
  'Export stopped. Nothing was saved.': 'Exportación detenida. No se guardó nada.',
  'There is not enough free storage for the export, so nothing was saved. Free some space or pick another folder, then try again.':
    'No hay suficiente espacio libre para la exportación, así que no se guardó nada. Libera espacio o elige otra carpeta e inténtalo de nuevo.',
  'The export could not be written, so nothing was saved. Try again, or pick another folder.':
    'No se pudo escribir la exportación, así que no se guardó nada. Inténtalo de nuevo o elige otra carpeta.',
  'Stopping the export…': 'Deteniendo la exportación…',
  'Exporting: {done} of {total} files.': 'Exportando: {done} de {total} archivos.',
  'Keep Sidekick open until it is done: in the background the phone may pause or end the export.':
    'Mantén Sidekick abierto hasta que termine: en segundo plano el teléfono puede pausar o cerrar la exportación.',
  'Stop the export': 'Detener la exportación',
  'The last export was cut off because Sidekick was closed. Export again. If its folder has a file that ends in “.part”, delete that file.':
    'La última exportación se interrumpió porque Sidekick se cerró. Exporta de nuevo. Si en la carpeta hay un archivo que termina en «.part», bórralo.',
  'Stopped. Nothing was changed.': 'Detenido. No se cambió nada.',
  'Saving the backup in the folder…': 'Guardando la copia en la carpeta…',
  'Exported {n} files to “{folder}”.': 'Se exportaron {n} archivos a «{folder}».',
  'Exported 1 file to “{folder}”.': 'Se exportó 1 archivo a «{folder}».',
  'Filling it in…': 'Rellenando…',
  'Find Sidekick under Downloaded apps or Installed apps and switch it on. If the switch is greyed out because Sidekick was installed from a file, open Sidekick’s App info, tap the three dots and choose Allow restricted settings, then try again.':
    'Busca Sidekick en Apps descargadas o Apps instaladas y actívalo. Si el interruptor aparece en gris porque Sidekick se instaló desde un archivo, abre la información de la app de Sidekick, toca los tres puntos, elige Permitir ajustes restringidos y vuelve a intentarlo.',
  'Follow-ups': 'Seguimientos',
  'Forward 5 seconds': 'Avanzar 5 segundos',
  'Full screen': 'Pantalla completa',
  'Get voice': 'Obtener voz',
  'Getting Sidekick ready': 'Preparando Sidekick',
  'Getting {name} speech ({mb} MB)': 'Obteniendo el habla de {name} ({mb} MB)',
  'Has not agreed to notes. With consent mode on, what they say is not kept.':
    'No ha aceptado las notas. Con el modo de consentimiento activado, lo que dice no se guarda.',
  Hide: 'Ocultar',
  'High contrast, off': 'Contraste alto, desactivado',
  'High contrast, on': 'Contraste alto, activado',
  'How Sidekick works': 'Cómo funciona Sidekick',
  'If one of these is a person, rename them and they go back in the list.':
    'Si una de estas es una persona, cámbiale el nombre y volverá a la lista.',
  'Include in backups and Export everything': 'Incluir en copias de seguridad y en Exportar todo',
  'Is this {name}?': '¿Es {name}?',
  'It is switched on.': 'Está activado.',
  "It's a small AI that runs on your phone, so it isn't an expert on deep specifics and can get things wrong. Check anything important.":
    'Es una IA pequeña que funciona en tu teléfono, así que no es experta en detalles muy específicos y puede equivocarse. Comprueba todo lo importante.',
  'Its limits': 'Sus límites',
  'Just freed {size} of old media.': 'Se liberaron {size} de archivos antiguos.',
  'Keep less so it fits': 'Conservar menos para que quepa',
  'Keep screen memories for': 'Conservar los recuerdos de pantalla durante',
  'Keep these captions as a note': 'Guardar estos subtítulos como nota',
  'Kept in Notes': 'Guardado en Notas',
  'Kept in Sidekick since {when}; edit it, delete it or send it to a notes app.':
    'Guardada en Sidekick desde {when}; edítala, elimínala o envíala a una app de notas.',
  'Keyboard settings': 'Ajustes del teclado',
  Kind: 'Tipo',
  'Language packs use {size} on this phone. {free} free.':
    'Los paquetes de idiomas ocupan {size} en este teléfono. {free} libres.',
  'Larger text': 'Texto más grande',
  'Last backup: {when}.': 'Última copia: {when}.',
  'Last heard {when}.': 'Última vez que se oyó: {when}.',
  'Less than a minute left': 'Queda menos de un minuto',
  'Listening back…': 'Escuchando de vuelta…',
  'Listening…': 'Escuchando…',
  'Load more': 'Cargar más',
  'Location isn’t allowed for Sidekick yet.': 'La ubicación aún no está permitida para Sidekick.',
  'Location unknown. Allow location for Sidekick, start listening, then try again.':
    'Ubicación desconocida. Permite la ubicación para Sidekick, empieza a escuchar y vuelve a intentarlo.',
  'Long-lived access token': 'Token de acceso de larga duración',
  'Long-press the home screen, tap Widgets and pick Sidekick.':
    'Mantén pulsada la pantalla de inicio, toca Widgets y elige Sidekick.',
  'Make Sidekick the phone’s assistant': 'Hacer de Sidekick el asistente del teléfono',
  'Make the token in Home Assistant: your profile, Security, Long-lived access tokens. The address and token are kept in this phone’s secure keystore and are not in exports or backups.':
    'Crea el token en Home Assistant: tu perfil, Seguridad, Tokens de acceso de larga duración. La dirección y el token se guardan en el almacén seguro de claves de este teléfono y no van en exportaciones ni copias de seguridad.',
  'Memories ({n})': 'Recuerdos ({n})',
  'Messages and notifications': 'Mensajes y notificaciones',
  'Music and video': 'Música y vídeo',
  'Name, e.g. Work': 'Nombre, p. ej. Trabajo',
  'Named automatically (they said their name).': 'Nombrada automáticamente (dijo su nombre).',
  'Needs a full https:// address.': 'Necesita una dirección https:// completa.',
  'Needs a full https:// address; not used.':
    'Necesita una dirección https:// completa; no se usa.',
  'Needs: {needs}': 'Necesita: {needs}',
  'Never read, and never remembered. Starts with password managers, banks and payment, and health apps; remove any you want, add more by package name.':
    'Nunca se leen ni se recuerdan. Empieza con gestores de contraseñas, bancos y pagos, y apps de salud; quita las que quieras y añade más por nombre de paquete.',
  'New name for {name}': 'Nuevo nombre para {name}',
  'New note': 'Nueva nota',
  'New routine': 'Nueva rutina',
  'News feed address': 'Dirección del canal de noticias',
  No: 'No',
  'No account, no cloud. Nothing you say, show or type is sent to anyone.':
    'Sin cuenta, sin nube. Nada de lo que dices, muestras o escribes se envía a nadie.',
  'No apps yet.': 'Aún no hay apps.',
  'No facts saved yet.': 'Aún no hay datos guardados.',
  'No follow-ups yet.': 'Aún no hay seguimientos.',
  'No notes with those words.': 'No hay notas con esas palabras.',
  'No notes yet.': 'Aún no hay notas.',
  'No saved photos yet. Photos you ask about are kept here.':
    'Aún no hay fotos guardadas. Las fotos sobre las que preguntas se guardan aquí.',
  'No time': 'Sin hora',
  'No voices yet. They appear as Sidekick hears people.':
    'Aún no hay voces. Aparecen cuando Sidekick oye a personas.',
  'None yet.': 'Todavía ninguna.',
  'Not allowed. The phone will not ask again: open its settings to allow it.':
    'No permitido. El teléfono no volverá a preguntar: abre sus ajustes para permitirlo.',
  'Not allowed. You can allow it later in Settings → Connections, or when you ask for it.':
    'No permitido. Puedes permitirlo más tarde en Ajustes → Conexiones, o cuando lo pidas.',
  'Not available in this version of Sidekick.': 'No disponible en esta versión de Sidekick.',
  'Not available on this phone': 'No disponible en este teléfono',
  'Not backed up yet.': 'Aún sin copia de seguridad.',
  'Not found.': 'No encontrado.',
  'Not tracked yet': 'Aún sin seguimiento',
  'Notes you write here or ask Sidekick to keep.':
    'Notas que escribes aquí o que pides a Sidekick que guarde.',
  'Nothing kept yet. Share something to Sidekick from any app, or use a button above.':
    'Aún no se ha guardado nada. Comparte algo con Sidekick desde cualquier app o usa un botón de arriba.',
  'Nothing kept.': 'Nada guardado.',
  'Nothing remembered yet.': 'Aún no se recuerda nada.',
  'Nothing remembered yet. What Sidekick sees, hears or is told to remember shows up here, by day.':
    'Aún no se recuerda nada. Lo que Sidekick ve, oye o debe recordar aparece aquí, por día.',
  'Nothing to allow: it opens your email app.': 'Nada que permitir: abre tu app de correo.',
  'Nothing to allow: it opens your music app.': 'Nada que permitir: abre tu app de música.',
  'Nothing to allow: the phone starts the call after you confirm.':
    'Nada que permitir: el teléfono inicia la llamada cuando confirmas.',
  'Nothing yet. Ask Sidekick to add an event or set an alarm and it shows here.':
    'Todavía nada. Pide a Sidekick que añada un evento o ponga una alarma y aparecerá aquí.',
  'Nothing yet. When you say e.g. “{name}, can you send the report by Friday?” it shows here.':
    'Todavía nada. Cuando digas, por ejemplo, «{name}, ¿puedes enviar el informe antes del viernes?», aparecerá aquí.',
  'Notifications are off for Sidekick, so results show only in the chat.':
    'Las notificaciones están desactivadas para Sidekick, así que los resultados solo aparecen en el chat.',
  'Notifications are off for Sidekick, so this reminder will not alert you.':
    'Las notificaciones están desactivadas para Sidekick, así que este recordatorio no te avisará.',
  OK: 'Aceptar',
  'Off by default, with its own agreement. When on, Sidekick keeps the text of what you look at, encrypted on this phone, so you can ask “what was that article I read about …?” or “what was that number?”. Passwords, codes and card numbers are never kept.':
    'Desactivado por defecto, con su propio acuerdo. Si se activa, Sidekick guarda el texto de lo que miras, cifrado en este teléfono, para que puedas preguntar «¿cuál era ese artículo que leí sobre …?» o «¿cuál era ese número?». Las contraseñas, los códigos y los números de tarjeta nunca se guardan.',
  'Off the record: shown here only, and can’t be kept.':
    'Confidencial: solo se muestra aquí y no se puede guardar.',
  'Off. Nothing is read.': 'Desactivado. No se lee nada.',
  'Off: screen memories stay on this phone only. On: they go into Drive backups and exports like everything else.':
    'Desactivado: los recuerdos de pantalla se quedan solo en este teléfono. Activado: van a las copias de Drive y a las exportaciones como todo lo demás.',
  'Off: turn on “Back up to Google Drive” in Connections.':
    'Desactivado: activa «Copia en Google Drive» en Conexiones.',
  'Offline knowledge uses {size} on this phone. {free} free.':
    'El conocimiento sin conexión ocupa {size} en este teléfono. {free} libres.',
  'Offline packs are not on the iPhone yet.':
    'Los paquetes sin conexión aún no están en el iPhone.',
  'On iPhone the speakers can’t be told apart, and captions stop when you leave this screen.':
    'En iPhone no se distingue a los hablantes y los subtítulos se detienen al salir de esta pantalla.',
  'On iPhone: {list}': 'En iPhone: {list}',
  'On. Sidekick reads the text on your screen only when you ask.':
    'Activado. Sidekick lee el texto de tu pantalla solo cuando se lo pides.',
  'Only kept facts are used in answers.': 'Solo los datos guardados se usan en las respuestas.',
  Open: 'Abrir',
  'Open Android’s Accessibility settings': 'Abrir los ajustes de accesibilidad de Android',
  'Open full screen': 'Abrir en pantalla completa',
  'Open in {app}': 'Abrir en {app}',
  'Open notes': 'Abrir notas',
  'Open phone settings': 'Abrir los ajustes del teléfono',
  'Open settings': 'Abrir ajustes',
  'Open storage settings': 'Abrir los ajustes de almacenamiento',
  'Opens a draft in your email app, with only the app version and phone model added.':
    'Abre un borrador en tu app de correo, solo con la versión de la app y el modelo del teléfono añadidos.',
  'Opens it in its app': 'Lo abre en su app',
  'Opens the choices': 'Abre las opciones',
  'Optional files that let Sidekick look things up without the internet, and quickly with it. Nothing is downloaded until you tap Download. They are used only on this phone.':
    'Archivos opcionales que permiten a Sidekick consultar cosas sin internet, y más rápido con él. No se descarga nada hasta que toques Descargar. Solo se usan en este teléfono.',
  'Otherwise Android may deliver reminders late.':
    'De lo contrario, Android puede entregar los recordatorios con retraso.',
  'Paste the token': 'Pega el token',
  'Paste what I copied': 'Pegar lo que copié',
  Pause: 'Pausar',
  'Pause 1 hour': 'Pausar 1 hora',
  'Pause 15 minutes': 'Pausar 15 minutos',
  'Pause listening here': 'Pausar la escucha aquí',
  'Paused. Nothing is read until you resume.': 'En pausa. No se lee nada hasta que reanudes.',
  'Phone assistant settings': 'Ajustes del asistente del teléfono',
  'Phone calls': 'Llamadas',
  'Photo no longer kept': 'Foto ya no guardada',
  'Photo. Drag over what to remove.': 'Foto. Arrastra sobre lo que quieres quitar.',
  'Pick a picture or a screenshot.': 'Elige una imagen o una captura de pantalla.',
  Play: 'Reproducir',
  'Play the recording': 'Reproducir la grabación',
  'Press and hold any setting to ask about it.':
    'Mantén pulsado cualquier ajuste para preguntar sobre él.',
  'Pull down Quick Settings, tap the pencil and drag “Ask Sidekick” in.':
    'Despliega los Ajustes rápidos, toca el lápiz y arrastra «Preguntar a Sidekick».',
  'Read the screen text': 'Leer el texto de la pantalla',
  'Read them again now': 'Leerlos de nuevo ahora',
  'Reading calendar': 'Leyendo el calendario',
  'Reading contacts': 'Leyendo los contactos',
  'Reading the clipboard is off. Turn it on in Settings, Connections.':
    'La lectura del portapapeles está desactivada. Actívala en Ajustes, Conexiones.',
  'Recommended for this phone: {model}': 'Recomendado para este teléfono: {model}',
  Reject: 'Rechazar',
  'Remember what I see on screen': 'Recordar lo que veo en pantalla',
  "Remembering what you saw and heard, reminders, drafting messages and emails, and telling you about what's in front of you.":
    'Recordar lo que viste y oíste, recordatorios, redactar mensajes y correos, y contarte lo que tienes delante.',
  "Remembering what you told it and showed it, reminders, calendar events, and telling you about what's in your photos.":
    'Recordar lo que le contaste y le enseñaste, recordatorios, eventos de calendario y contarte lo que hay en tus fotos.',
  Remove: 'Quitar',
  'Remove file {name}': 'Quitar el archivo {name}',
  'Remove folder {name}': 'Quitar la carpeta {name}',
  'Remove from this phone': 'Quitar de este teléfono',
  'Remove photo folder {name}': 'Quitar la carpeta de fotos {name}',
  Rename: 'Renombrar',
  'Rename {name}': 'Renombrar {name}',
  Resume: 'Reanudar',
  Routine: 'Rutina',
  'Runs on your phone, with no account and no tracking.':
    'Funciona en tu teléfono, sin cuenta y sin seguimiento.',
  'Save and check': 'Guardar y comprobar',
  'Save notes': 'Guardar notas',
  'Save wake word': 'Guardar la palabra de activación',
  'Saved (type to replace)': 'Guardado (escribe para reemplazar)',
  'Saved.': 'Guardado.',
  'Say it': 'Decirlo',
  'Say “remember that…” to save a fact.': 'Di «recuerda que…» para guardar un dato.',
  'Say “this is home” where you are to name a place.':
    'Di «esto es mi casa» donde estés para ponerle nombre a un lugar.',
  'Says it again': 'Lo repite',
  'Screen memory': 'Memoria de pantalla',
  'SearXNG server address': 'Dirección del servidor SearXNG',
  'Search notes': 'Buscar notas',
  'Send feedback': 'Enviar comentarios',
  Show: 'Mostrar',
  'Show more': 'Mostrar más',
  'Showing what the microphone hears. Switch to what the phone plays':
    'Muestra lo que oye el micrófono. Cambiar a lo que reproduce el teléfono',
  'Showing what the phone plays. Switch to the microphone':
    'Muestra lo que reproduce el teléfono. Cambiar al micrófono',
  'Sidekick doesn’t know your voice yet; it learns it from your next spoken questions.':
    'Sidekick aún no conoce tu voz; la aprende con tus próximas preguntas habladas.',
  'Sidekick hit a problem on this screen. Nothing you saved is lost.':
    'Sidekick tuvo un problema en esta pantalla. No se pierde nada de lo que guardaste.',
  'Sidekick is locked': 'Sidekick está bloqueado',
  'Sidekick is ready: choose above, then it opens.':
    'Sidekick está listo: elige arriba y se abrirá.',
  'Sidekick is your phone’s assistant.': 'Sidekick es el asistente de tu teléfono.',
  'Sidekick needs {size} more free space on this phone.':
    'Sidekick necesita {size} más de espacio libre en este teléfono.',
  'Sidekick uses {used} · {free} free on the phone':
    'Sidekick usa {used} · {free} libres en el teléfono',
  'Smaller text': 'Texto más pequeño',
  Someone: 'Alguien',
  'Something to keep': 'Algo que guardar',
  'Something went wrong': 'Algo salió mal',
  'Source: microphone': 'Fuente: micrófono',
  'Source: phone audio': 'Fuente: audio del teléfono',
  'Speak English': 'Hablar en inglés',
  'Speak {name}': 'Hablar en {name}',
  Start: 'Iniciar',
  'Start again from the suggested list': 'Empezar de nuevo con la lista sugerida',
  'Start subtitles': 'Iniciar subtítulos',
  'Start with when: "Every day at 6pm …", "Whenever Sam messages me, …" or "When a notification about my parcel arrives, …".':
    'Empieza por el cuándo: «Cada día a las 18:00 …», «Cuando Sam me escriba, …» o «Cuando llegue una notificación sobre mi paquete, …».',
  'Starting…': 'Iniciando…',
  'Stop excluding {app}': 'Dejar de excluir {app}',
  'Stop subtitles': 'Detener subtítulos',
  'Stop the recording': 'Detener la grabación',
  'Storage used by kind': 'Almacenamiento usado por tipo',
  'Subtitles are off.': 'Los subtítulos están desactivados.',
  'Subtitles could not start. Tap Start to try again.':
    'No se pudieron iniciar los subtítulos. Toca Iniciar para intentarlo de nuevo.',
  'Suggested (approve, edit or dismiss)': 'Sugeridos (aprobar, editar o descartar)',
  'Suggested from what you said (only used once you approve)':
    'Sugerido a partir de lo que dijiste (solo se usa cuando lo apruebes)',
  'Suggested {kind}': 'Sugerido: {kind}',
  'Switch lights, heating and other devices by asking, through Apple Home on this iPhone, or through your own Home Assistant box on your Wi-Fi (the box is used when you enter one).':
    'Controla luces, calefacción y otros dispositivos pidiéndolo, mediante Apple Home en este iPhone o mediante tu propia caja de Home Assistant en tu Wi-Fi (se usa la caja cuando introduces una).',
  'Switch lights, heating and other devices by asking, through your own Home Assistant box on your Wi-Fi.':
    'Controla luces, calefacción y otros dispositivos pidiéndolo, mediante tu propia caja de Home Assistant en tu Wi-Fi.',
  'Switch on “Sidekick voice typing” in the list that opens.':
    'Activa «Escritura por voz de Sidekick» en la lista que se abre.',
  'Take back in phone settings': 'Revocar en los ajustes del teléfono',
  'Tap one to add it.': 'Toca una para añadirla.',
  'That is not an address. Use the one you open Home Assistant with in your browser.':
    'Eso no es una dirección. Usa la que utilizas para abrir Home Assistant en tu navegador.',
  'The address and token were removed from this phone.':
    'La dirección y el token se quitaron de este teléfono.',
  'The lines were deleted.': 'Se eliminaron las líneas.',
  'The passphrase could not be kept on this phone.':
    'No se pudo guardar la frase de contraseña en este teléfono.',
  'The picture model is on this phone ({size} GB).':
    'El modelo de imágenes está en este teléfono ({size} GB).',
  'The wake word can\'t be empty. Keeping "{word}".':
    'La palabra de activación no puede estar vacía. Se mantiene «{word}».',
  'The {name} voice isn’t downloaded, so it can’t be spoken offline. Translations are still shown.':
    'La voz de {name} no está descargada, así que no se puede reproducir sin conexión. Las traducciones se siguen mostrando.',
  'There is nothing copied.': 'No hay nada copiado.',
  'They do not fit.': 'No caben.',
  'Things they say about themselves (“I live in Leeds”) are suggested here.':
    'Lo que dicen de sí mismos («vivo en Leeds») se sugiere aquí.',
  'Things you share, copy, pick as a screenshot or say are kept on this phone. Ask about them in the chat. Dates in them can become reminders you approve here.':
    'Lo que compartes, copias, eliges como captura o dices se guarda en este teléfono. Pregunta por ello en el chat. Las fechas que contengan pueden convertirse en recordatorios que apruebas aquí.',
  'This can’t be undone.': 'Esto no se puede deshacer.',
  'This iPhone can’t hear {name} offline. You can still speak; your words are shown and spoken in {name}.':
    'Este iPhone no puede oír {name} sin conexión. Aun así puedes hablar; tus palabras se muestran y se dicen en {name}.',
  'This note was deleted.': 'Esta nota se eliminó.',
  'This person was deleted.': 'Esta persona se eliminó.',
  'This phone': 'Este teléfono',
  'This phone has no {name} voice, so translations are shown but not spoken.':
    'Este teléfono no tiene voz de {name}, así que las traducciones se muestran pero no se dicen.',
  'Tick what you want. The phone asks about each one only when you tap Allow. Anything else asks the first time you need it. Every time Sidekick uses another app, a card asks first; you can change that in Settings.':
    'Marca lo que quieras. El teléfono pregunta por cada uno solo cuando tocas Permitir. Todo lo demás pregunta la primera vez que se necesita. Cada vez que Sidekick usa otra app, una tarjeta pregunta antes; puedes cambiarlo en Ajustes.',
  Title: 'Título',
  'To hear {name}, Sidekick needs a {mb} MB download once (then it works offline). You can still speak; they can reply after it is in.':
    'Para oír {name}, Sidekick necesita una descarga única de {mb} MB (después funciona sin conexión). Aun así puedes hablar; podrán responder cuando termine.',
  'To-dos and reminders': 'Tareas y recordatorios',
  'Together your choices use about {total} in the long run (anything kept for ever counted for a year); {room} is free for them.':
    'Tus opciones juntas usarán unos {total} a largo plazo (lo que se guarda para siempre cuenta por un año); hay {room} libres para ellas.',
  'Translating text needs nothing: Sidekick does it itself. Interpreting a conversation needs a speech model for the other person’s language. Languages that share a model are one download, and the phone’s own voice for a language is installed separately.':
    'Traducir texto no necesita nada: Sidekick lo hace solo. Interpretar una conversación necesita un modelo de voz para el idioma de la otra persona. Los idiomas que comparten modelo son una sola descarga, y la voz del propio teléfono para un idioma se instala aparte.',
  'Translating…': 'Traduciendo…',
  'Turn an app off and Sidekick never reads, keeps or summarises its notifications, and cannot reply to or clear them. Notifications an app marks as private on the lock screen, and authenticator and password apps, are left alone. Apps appear here after they first post a notification.':
    'Desactiva una app y Sidekick nunca leerá, guardará ni resumirá sus notificaciones, ni podrá responderlas o borrarlas. Las notificaciones que una app marca como privadas en la pantalla de bloqueo, y las apps de autenticación y de contraseñas, se dejan intactas. Las apps aparecen aquí después de publicar su primera notificación.',
  'Turn on': 'Activar',
  'Turn on voice typing keyboard': 'Activar el teclado de escritura por voz',
  'Type {word} to confirm': 'Escribe {word} para confirmar',
  Undo: 'Deshacer',
  Unlock: 'Desbloquear',
  'Up to {n} feeds.': 'Hasta {n} canales.',
  'Use all Recommended values': 'Usar todos los valores recomendados',
  'Use contact {name}': 'Usar el contacto {name}',
  'Use {name}': 'Usar {name}',
  'Version {v}': 'Versión {v}',
  'Video position': 'Posición del vídeo',
  'Wait for Wi-Fi': 'Esperar al Wi-Fi',
  'Waiting for Wi-Fi…': 'Esperando al Wi-Fi…',
  'Waiting for an internet connection…': 'Esperando una conexión a internet…',
  'Waiting for sound…': 'Esperando sonido…',
  'Waiting for you to turn it on in Android’s Accessibility settings.':
    'Esperando a que lo actives en los ajustes de accesibilidad de Android.',
  'Wake word set to "{word}".': 'Palabra de activación establecida en «{word}».',
  What: 'Qué',
  'What Sidekick does': 'Qué hace Sidekick',
  'What is sent: your command, or a request for your device list, with the access token, to the address below and nowhere else. Nothing goes to any cloud. Unlocking a door, disarming an alarm or opening a garage always asks you to confirm first.':
    'Qué se envía: tu orden, o una petición de tu lista de dispositivos, con el token de acceso, a la dirección de abajo y a ningún otro sitio. Nada va a ninguna nube. Abrir una puerta, desactivar una alarma o abrir un garaje siempre te pide confirmar antes.',
  "What it's good at": 'En qué es bueno',
  'What should Sidekick be able to use?': '¿Qué debería poder usar Sidekick?',
  'What the camera saw': 'Lo que vio la cámara',
  'When, e.g. “next Tuesday at 3” (optional)':
    'Cuándo, p. ej. «el próximo martes a las 3» (opcional)',
  'While it is on, Android shows a notice that the service can see what is on your screen, and Sidekick shows a notification with a Pause button. Some apps hide their text from every app that is not a screen reader; Sidekick cannot read those.':
    'Mientras está activado, Android muestra un aviso de que el servicio puede ver lo que hay en tu pantalla, y Sidekick muestra una notificación con un botón de Pausa. Algunas apps ocultan su texto a toda app que no sea un lector de pantalla; Sidekick no puede leerlas.',
  'Wikipedia text is CC BY-SA 4.0; news headlines from GDELT (gdeltproject.org) link to the publisher.':
    'El texto de Wikipedia es CC BY-SA 4.0; los titulares de noticias de GDELT (gdeltproject.org) enlazan con el editor.',
  'Working out time left…': 'Calculando el tiempo restante…',
  'Works offline': 'Funciona sin conexión',
  'Write a note': 'Escribe una nota',
  'Write something to keep': 'Escribe algo para guardar',
  Yes: 'Sí',
  You: 'Tú',
  'You are off the record, so nothing can be kept right now.':
    'Estás en modo confidencial, así que ahora no se puede guardar nada.',
  'Your data stays on your phone': 'Tus datos se quedan en tu teléfono',
  'Your iPhone has its own on-device speech and voices. Translating text needs nothing to download. Add a language’s dictation under Settings → General → Keyboard → Dictation and its voice under Accessibility → Spoken Content.':
    'Tu iPhone tiene su propio reconocimiento de voz y voces en el dispositivo. Traducir texto no necesita descargar nada. Añade el dictado de un idioma en Ajustes → General → Teclado → Dictado y su voz en Accesibilidad → Contenido hablado.',
  'Your phone blocks this (Advanced Protection or a restriction), so it cannot be turned on.':
    'Tu teléfono lo bloquea (Protección avanzada o una restricción), así que no se puede activar.',
  'Your places': 'Tus lugares',
  'Your routines ({n} of {max})': 'Tus rutinas ({n} de {max})',
  'agreed to notes': 'aceptó las notas',
  'build {n}': 'compilación {n}',
  'call someone after you confirm on a card':
    'llamar a alguien después de que confirmes en una tarjeta',
  'failed.': 'falló.',
  'failed:': 'falló:',
  fast: 'rápido',
  'find a number or email when you say a name':
    'encontrar un número o correo cuando dices un nombre',
  'find and show photos when you ask': 'encontrar y mostrar fotos cuando lo pides',
  'last ran {when}': 'última ejecución {when}',
  medium: 'medio',
  'not available': 'no disponible',
  paused: 'en pausa',
  photo: 'foto',
  'play songs and videos in your music apps': 'reproducir canciones y vídeos en tus apps de música',
  'read what you missed and answer messages after you confirm; show reminders':
    'leer lo que te perdiste y responder mensajes cuando confirmes; mostrar recordatorios',
  'say where you are and what is near': 'decir dónde estás y qué hay cerca',
  selected: 'seleccionado',
  slower: 'más lento',
  'tell you what is coming up and add events after you confirm':
    'decirte qué viene y añadir eventos cuando confirmes',
  to: 'a',
  'write an email in your email app, ready for you to send':
    'escribir un correo en tu app de correo, listo para enviar',
  '{name} is forgotten. This can’t be undone.': '{name} se olvida. Esto no se puede deshacer.',
  '{notes} notes, {files} passages read, {events} events, {notifications} notifications kept.':
    '{notes} notas, {files} pasajes leídos, {events} eventos, {notifications} notificaciones guardadas.',
  '{n} days': '{n} días',
  '{n} downloads take about {size} on this phone. {free} is free.':
    '{n} descargas ocupan unos {size} en este teléfono. Hay {free} libres.',
  '{n} kept screens will be deleted from this phone. This can’t be undone.':
    'Se eliminarán {n} pantallas guardadas de este teléfono. Esto no se puede deshacer.',
  '1 kept screen will be deleted from this phone. This can’t be undone.':
    'Se eliminará 1 pantalla guardada de este teléfono. Esto no se puede deshacer.',
  '{n} lines': '{n} líneas',
  '1 line': '1 línea',
  '{n} memories': '{n} recuerdos',
  '{n} passages read.': '{n} pasajes leídos.',
  '1 passage read.': '1 pasaje leído.',
  '{n} positions kept.': '{n} posiciones guardadas.',
  '1 position kept.': '1 posición guardada.',
  '{n} screens kept.': '{n} pantallas guardadas.',
  '{phone} · {speed} for AI': '{phone} · {speed} para IA',
  '"{word}" can\'t be used as a wake word (unsupported letters). Keeping "{kept}".':
    '«{word}» no se puede usar como palabra de activación (letras no admitidas). Se mantiene «{kept}».',
  'App password': 'Contraseña de aplicación',
  'Ask Sidekick to read your newest mail, find a message, or write a draft, using your own mailbox.':
    'Pide a Sidekick que lea tu correo más reciente, busque un mensaje o escriba un borrador, con tu propio buzón.',
  'Connected. Mail is on: ask about your mail in the chat.':
    'Conectado. El correo está activado: pregunta por tu correo en el chat.',
  'Incoming mail server (IMAP)': 'Servidor de correo entrante (IMAP)',
  'Mail works on Android only for now: this phone cannot connect a mailbox.':
    'El correo solo funciona en Android por ahora: este teléfono no puede conectar un buzón.',
  'Outgoing mail server (SMTP), if different': 'Servidor de correo saliente (SMTP), si es distinto',
  'Paste the app password': 'Pega la contraseña de aplicación',
  'Sidekick connects to the servers you type below and to nothing else, always encrypted, and only while you ask. Your mail is read on this phone and is not kept; the password stays in the secure keystore, not in exports or backups. Nothing is sent or saved to your mailbox until you tap Send or Save to Drafts on the card showing the mail.':
    'Sidekick se conecta solo a los servidores que escribes abajo, siempre cifrado y solo cuando preguntas. Tu correo se lee en este teléfono y no se guarda; la contraseña queda en el almacén seguro, no en exportaciones ni copias. No se envía ni guarda nada en tu buzón hasta que pulses Enviar o Guardar en borradores en la tarjeta que muestra el correo.',
  'The mail settings and password were removed from this phone.':
    'Los ajustes de correo y la contraseña se han quitado de este teléfono.',
  'Use an app password made in your mail account’s security page, not your main password. Port 993 (SSL/TLS) is used for incoming mail unless you add another, such as imap.example.org:993; outgoing uses 465, or add :587 for STARTTLS.':
    'Usa una contraseña de aplicación creada en la página de seguridad de tu cuenta de correo, no tu contraseña principal. Para el correo entrante se usa el puerto 993 (SSL/TLS) salvo que añadas otro, como imap.example.org:993; el saliente usa 465, o añade :587 para STARTTLS.',
  'User name': 'Nombre de usuario',
  'your email address': 'tu dirección de correo',
  '(auto)': '(auto)',
  '1 file': '1 archivo',
  '1 hour': '1 hora',
  '1 message is waiting its turn.': '1 mensaje espera su turno.',
  '1 message, up to the latest.': '1 mensaje, hasta el último.',
  '1 minute': '1 minuto',
  '1 minute ago': 'hace 1 minuto',
  '1 photo': '1 foto',
  'A document, spreadsheet, picture, recording, video or any file to ask about':
    'Un documento, una hoja de cálculo, una imagen, una grabación, un vídeo o cualquier archivo sobre el que preguntar',
  'A message can carry up to {n} photos and files.':
    'Un mensaje puede llevar hasta {n} fotos y archivos.',
  'About “{subject}”': 'Sobre «{subject}»',
  'Adding in {n} s': 'Añadiendo en {n} s',
  'Saving in {n} s': 'Guardando en {n} s',
  'Allow the camera to capture.': 'Permite que la cámara capture.',
  'Answer ready': 'Respuesta lista',
  'Answer: {text}': 'Respuesta: {text}',
  'Answered in {n} s': 'Respondida en {n} s',
  'As a PDF': 'Como PDF',
  'As text': 'Como texto',
  'Ask anything, or tap the camera.': 'Pregunta lo que quieras o toca la cámara.',
  'Asked Sidekick': 'Preguntó a Sidekick',
  'Asking about the part you picked': 'Preguntando sobre la parte que elegiste',
  'Asking about the shared picture': 'Preguntando sobre la imagen compartida',
  'Asking about your screen': 'Preguntando sobre tu pantalla',
  'Asking about your screen (text only)': 'Preguntando sobre tu pantalla (solo texto)',
  'At {time}': 'En {time}',
  'Attached: {name}': 'Adjunto: {name}',
  'Back camera': 'Cámara trasera',
  Call: 'Llamar',
  'Calling in {n} s': 'Llamando en {n} s',
  'Camera memory is off': 'La memoria de cámara está desactivada',
  'Camera permission is needed.': 'Se necesita permiso para la cámara.',
  Cancelled: 'Cancelado',
  'Captured · keep holding to add a voice note':
    'Capturado · sigue pulsando para añadir una nota de voz',
  Copied: 'Copiado',
  Copy: 'Copiar',
  "Couldn't connect. Check your internet and try again.":
    'No se pudo conectar. Revisa tu conexión a internet e inténtalo de nuevo.',
  "Couldn't cut that part out.": 'No se pudo recortar esa parte.',
  "Couldn't hear you. {reason}": 'No te pude oír. {reason}',
  "Couldn't keep that.": 'No se pudo guardar.',
  "Couldn't open the file picker.": 'No se pudo abrir el selector de archivos.',
  "Couldn't read the screen (the app on screen may block it, or Read the screen text is off in Settings).":
    'No se pudo leer la pantalla (la aplicación en pantalla puede bloquearlo, o «Leer el texto de la pantalla» está desactivado en Ajustes).',
  "Couldn't save the sheet.": 'No se pudo guardar la hoja.',
  "Couldn't save. {reason}": 'No se pudo guardar. {reason}',
  "Couldn't start listening. {reason}": 'No se pudo empezar a escuchar. {reason}',
  "Couldn't start the live camera.": 'No se pudo iniciar la cámara en vivo.',
  "Couldn't take the photo. {reason}": 'No se pudo hacer la foto. {reason}',
  "Couldn't take the video. {reason}": 'No se pudo grabar el vídeo. {reason}',
  'Delete this exchange?': '¿Borrar este intercambio?',
  'Delete this moment?': '¿Borrar este momento?',
  'Deleted that moment.': 'Momento borrado.',
  'Deleted. The chat’s summary is being written again without it.':
    'Borrado. El resumen del chat se está escribiendo de nuevo sin esto.',
  'Deleted. The chat’s summary was cleared, as it could have held it.':
    'Borrado. Se vació el resumen del chat, porque podía incluirlo.',
  "Didn't work": 'No funcionó',
  Document: 'Documento',
  'E-book': 'Libro electrónico',
  'Earlier conversation': 'Conversación anterior',
  Editing: 'Editando',
  'Editing a queued message: it waits until you send.':
    'Editando un mensaje en espera: espera hasta que lo envíes.',
  'Editing your last question: sending replaces it and its answer.':
    'Editando tu última pregunta: al enviar, sustituye a la pregunta y su respuesta.',
  'Email it': 'Enviar por correo',
  File: 'Archivo',
  'File {i} of {n}: {status}': 'Archivo {i} de {n}: {status}',
  'From earlier in this chat, {day}: {quote}. Go to it':
    'De antes en este chat, {day}: {quote}. Ir allí',
  'From your memory · {label}': 'De tu memoria · {label}',
  'Front camera': 'Cámara frontal',
  'Getting ready, sends by itself': 'Preparándose, se envía solo',
  'Getting ready…': 'Preparándose…',
  'Getting ready, about {n} s…': 'Preparándose, unos {n} s…',
  'Thinking…': 'Pensando…',
  'Loading the model…': 'Cargando el modelo…',
  'Loading model…': 'Cargando el modelo…',
  'Testing {chip} (first run only)…': 'Probando {chip} (solo la primera vez)…',
  'How can I help?': '¿En qué puedo ayudar?',
  'I couldn’t make the file.': 'No pude crear el archivo.',
  'I couldn’t read that to answer. Try sending it again.':
    'No pude leerlo para responder. Intenta enviarlo de nuevo.',
  "I didn't catch that.": 'No lo he entendido.',
  "I stopped to listen, but didn't catch what you said. Please say it again.":
    'Me detuve a escuchar, pero no entendí lo que dijiste. Por favor, repítelo.',
  'Instructions only: nothing around you is transcribed; say “Sidekick …” or hold the mic.':
    'Solo instrucciones: no se transcribe nada de lo que te rodea; di «Sidekick …» o mantén pulsado el micrófono.',
  'Interrupted — check before trying again.':
    'Interrumpido: compruébalo antes de volver a intentarlo.',
  'It waits until this answer is finished': 'Espera hasta que termine esta respuesta',
  'Keep it': 'Conservar',
  'Let go to send, slide away to keep': 'Suelta para enviar, desliza para conservar',
  'Let go when done': 'Suelta cuando termines',
  'Listen is on with Instructions only: I wait for {wake} and nothing else around you is written down or kept. {ask}':
    'Escuchar está activado solo para instrucciones: espero {wake} y nada más de lo que te rodea se anota ni se guarda. {ask}',
  'Listen is on: I write down what is said around you and keep it, with short notes of each conversation, in Memory (the menu at the top left). {ask} Anything else you say is kept, not answered.':
    'Escuchar está activado: anoto lo que se dice a tu alrededor y lo guardo, con notas breves de cada conversación, en Memoria (el menú de arriba a la izquierda). {ask} Todo lo demás que digas se guarda, pero no se responde.',
  'Listen is on: what is said around you is shown here as it is heard, but not kept. {ask} Anything else you say is not answered.':
    'Escuchar está activado: lo que se dice a tu alrededor se muestra aquí según se oye, pero no se guarda. {ask} Todo lo demás que digas no se responde.',
  'Listening paused. Tap to resume.': 'Escucha en pausa. Toca para reanudar.',
  'Listening {time}': 'Escuchando {time}',
  'Listening, tap when done': 'Escuchando, toca cuando termines',
  'Listening. {hint}': 'Escuchando. {hint}',
  'Long-press to select text': 'Mantén pulsado para seleccionar texto',
  'Look it up online': 'Buscarlo en internet',
  'Microphone permission is needed.': 'Se necesita permiso para el micrófono.',
  'New conversation, {gap}': 'Nueva conversación, {gap}',
  Next: 'Siguiente',
  'No screenshot to save (the app on screen may block them).':
    'No hay captura de pantalla que guardar (la aplicación en pantalla puede bloquearlas).',
  'Not keeping video: storage is low. {cam}':
    'No se guarda vídeo: queda poco almacenamiento. {cam}',
  'Nothing heard yet.': 'Todavía no se ha oído nada.',
  'Nothing you say here is saved.': 'Nada de lo que digas aquí se guarda.',
  Notification: 'Notificación',
  'Off the record: nothing is saved. Leave it to save photos.':
    'Confidencial: no se guarda nada. Sal de este modo para guardar fotos.',
  Offline: 'Sin conexión',
  'Offline · no internet': 'Sin conexión · sin internet',
  'Offline: answers come only from this phone. Tap to allow online lookup.':
    'Sin conexión: las respuestas vienen solo de este teléfono. Toca para permitir la búsqueda en línea.',
  'Offline: no internet. Answers come only from this phone.':
    'Sin conexión: no hay internet. Las respuestas vienen solo de este teléfono.',
  'One-time setup': 'Configuración única',
  Online: 'En línea',
  'Online: questions may be looked up on Wikipedia and DuckDuckGo. Tap to go offline.':
    'En línea: las preguntas pueden consultarse en Wikipedia y DuckDuckGo. Toca para pasar a sin conexión.',
  'Only hear what I say to Sidekick': 'Oír solo lo que le digo a Sidekick',
  'Open saved facts': 'Abrir datos guardados',
  'Open {title}': 'Abrir {title}',
  'Opening the browser…': 'Abriendo el navegador…',
  'Opening the file…': 'Abriendo el archivo…',
  'Opens in your browser': 'Se abre en tu navegador',
  'Opens your email app with a draft saying the reason and what was asked for. You can change it before sending; the picture isn’t attached. Reports help make the picture tool safer.':
    'Abre tu aplicación de correo con un borrador que indica el motivo y lo que se pidió. Puedes cambiarlo antes de enviar; la imagen no se adjunta. Los informes ayudan a que la herramienta de imágenes sea más segura.',
  PDF: 'PDF',
  'PDF · {name}': 'PDF · {name}',
  'Pause when done': 'Haz una pausa al terminar',
  'Paused while the phone is locked': 'En pausa mientras el teléfono está bloqueado',
  'Paused. {cam} is not filming': 'En pausa. {cam} no está grabando',
  'Person {n}': 'Persona {n}',
  'Photo {name}': 'Foto {name}',
  Picture: 'Imagen',
  'Picture Sidekick drew': 'Imagen que dibujó Sidekick',
  'Picture from {time}': 'Imagen de {time}',
  'Play video {name}': 'Reproducir el vídeo {name}',
  'Play video {name}, {length}': 'Reproducir el vídeo {name}, {length}',
  Queued: 'En cola',
  'Reading the recording': 'Leyendo la grabación',
  'Reading the screen…': 'Leyendo la pantalla…',
  'Reading the video': 'Leyendo el vídeo',
  'Reading {name}…': 'Leyendo {name}…',
  'Reading {name}… {pct}%': 'Leyendo {name}… {pct} %',
  'Reading… {pct}%': 'Leyendo… {pct} %',
  Recording: 'Grabación',
  'Recording · {name}': 'Grabación · {name}',
  'Remove {label}': 'Quitar {label}',
  'Report this picture': 'Informar sobre esta imagen',
  'Routine: {name}': 'Rutina: {name}',
  'Saved photo': 'Foto guardada',
  'Saved photo with note: “{note}”': 'Foto guardada con nota: «{note}»',
  'Saved screenshot': 'Captura guardada',
  'Scheduling in {n} s': 'Programando en {n} s',
  Screen: 'Pantalla',
  'Search with Google Lens': 'Buscar con Google Lens',
  'Selected text · {text}': 'Texto seleccionado · {text}',
  'Send now': 'Enviar ahora',
  'Send the report?': '¿Enviar el informe?',
  'Sending in {n} s': 'Enviando en {n} s',
  'Share as PDF': 'Compartir como PDF',
  'Share as a Word file': 'Compartir como archivo de Word',
  'Share chat from here': 'Compartir el chat desde aquí',
  'Share the PDF anyway': 'Compartir el PDF de todos modos',
  'Share {name}': 'Compartir {name}',
  'Shared to Sidekick. Keep it to ask about later?':
    'Compartido con Sidekick. ¿Conservarlo para preguntar sobre ello más tarde?',
  'Show what is heard, here': 'Mostrar aquí lo que se oye',
  'Show {n} more': 'Mostrar {n} más',
  'Shows what was said before': 'Muestra lo que se dijo antes',
  "Sidekick couldn't read or save that just now. Try again.":
    'Sidekick no pudo leer ni guardar eso ahora. Inténtalo de nuevo.',
  'Sidekick downloads its AI once ({size}, best on Wi-Fi), then runs on this phone.':
    'Sidekick descarga su IA una sola vez ({size}, mejor con wifi) y después funciona en este teléfono.',
  'Sidekick needs your permission for that. You can allow it in Settings.':
    'Sidekick necesita tu permiso para eso. Puedes concederlo en Ajustes.',
  Slides: 'Diapositivas',
  'Slowed down to save battery': 'Ralentizado para ahorrar batería',
  'Slowed down: the phone is short of memory': 'Ralentizado: al teléfono le falta memoria',
  'Slowed down: the phone is warm': 'Ralentizado: el teléfono está caliente',
  'Some letters here can’t be shown in a PDF made on the phone (they would show as “?”). A Word file keeps every script.':
    'Algunas letras de aquí no se pueden mostrar en un PDF creado en el teléfono (aparecerían como «?»). Un archivo de Word conserva todos los alfabetos.',
  'Something went wrong answering that. Try again.':
    'Algo salió mal al responder. Inténtalo de nuevo.',
  'Something went wrong. Try again.': 'Algo salió mal. Inténtalo de nuevo.',
  'A file Sidekick needs arrived damaged or changed, so it was deleted. Try again, on Wi-Fi if you can.':
    'Un archivo que Sidekick necesita llegó dañado o cambiado, así que se ha borrado. Inténtalo de nuevo, con wifi si puedes.',
  'Sorry, looking at the picture took too long on this phone, so I stopped. Please try again, or ask about the text in it.':
    'Lo siento, mirar la imagen tardó demasiado en este teléfono, así que me detuve. Inténtalo de nuevo o pregunta por el texto que contiene.',
  'Sorry, that took too long on this phone, so I stopped. Please try again.':
    'Lo siento, eso tardó demasiado en este teléfono, así que me detuve. Inténtalo de nuevo.',
  'Sources · {n}': 'Fuentes · {n}',
  Spreadsheet: 'Hoja de cálculo',
  'Stopped.': 'Detenido.',
  'Stops listening and asks what you said': 'Deja de escuchar y pregunta lo que dijiste',
  'Stops listening and sends what you said': 'Deja de escuchar y envía lo que dijiste',
  'Stops listening and sends what you said. It waits until this answer is finished.':
    'Deja de escuchar y envía lo que dijiste. Espera hasta que termine esta respuesta.',
  'Stops listening. Your words stay in the box to edit or send.':
    'Deja de escuchar. Tus palabras se quedan en el cuadro para editarlas o enviarlas.',
  'Stops the answer being written': 'Detiene la escritura de la respuesta',
  'Subject: {subject}': 'Asunto: {subject}',
  Talk: 'Hablar',
  'Tap Send when done': 'Toca Enviar cuando termines',
  'Tap the mic when done': 'Toca el micrófono cuando termines',
  'Tap to stop reading aloud. Long-press to select text':
    'Toca para dejar de leer en voz alta. Mantén pulsado para seleccionar texto',
  'Tap to talk, then tap Send. Or hold to talk and let go to send.':
    'Toca para hablar y luego toca Enviar. O mantén pulsado para hablar y suelta para enviar.',
  'Tell the developer this picture is harmful or wrong':
    'Informa al desarrollador de que esta imagen es dañina o errónea',
  Text: 'Texto',
  'That app is no longer waiting for the text. Copy it instead.':
    'Esa aplicación ya no espera el texto. Cópialo en su lugar.',
  "The AI didn't load. {reason}": 'La IA no se cargó. {reason}',
  'The answer is in Sidekick on your phone.': 'La respuesta está en Sidekick, en tu teléfono.',
  'The photo that would be sent to Google Lens': 'La foto que se enviaría a Google Lens',
  'The picture, the video of it and what was written down about it are removed from this phone.':
    'La imagen, su vídeo y lo que se anotó sobre ella se eliminan de este teléfono.',
  'The question and its answer leave the chat and memory.':
    'La pregunta y su respuesta salen del chat y de la memoria.',
  'The question and its answer leave the chat and memory. If the chat’s running summary held it, the summary is written again from what is left.':
    'La pregunta y su respuesta salen del chat y de la memoria. Si el resumen del chat las incluía, se vuelve a escribir con lo que queda.',
  'The video file is no longer on this phone, so it can’t be played here.':
    'El archivo de vídeo ya no está en este teléfono, así que no se puede reproducir aquí.',
  "There isn't enough room on this phone. Free some space, then try again.":
    'No hay espacio suficiente en este teléfono. Libera algo de espacio y vuelve a intentarlo.',
  'Thought {n} s': 'Pensó {n} s',
  'To ask me something, say {wake} first, or use the mic or the keyboard.':
    'Para preguntarme algo, di primero {wake} o usa el micrófono o el teclado.',
  'To: {recipients}': 'Para: {recipients}',
  Today: 'Hoy',
  'Transcribing…': 'Transcribiendo…',
  'Turning it into text on this phone… {pct}%. You can leave the app; it carries on.':
    'Convirtiéndolo en texto en este teléfono… {pct} %. Puedes salir de la aplicación; sigue en marcha.',
  'Turning its speech into text on this phone… {pct}%. You can leave the app; it carries on.':
    'Convirtiendo su voz en texto en este teléfono… {pct} %. Puedes salir de la aplicación; sigue en marcha.',
  'USB camera': 'Cámara USB',
  'Version {i} of {n}': 'Versión {i} de {n}',
  'Video still': 'Fotograma del vídeo',
  'Video · {name}': 'Vídeo · {name}',
  'Voice chat ended: I heard nothing.': 'Chat de voz terminado: no oí nada.',
  'Voice {id}': 'Voz {id}',
  'Waiting for internet: sends by itself': 'Esperando internet: se envía solo',
  'Watching. {cam}': 'Observando. {cam}',
  'Web page': 'Página web',
  'Web page · {name}': 'Página web · {name}',
  'What is wrong with it?': '¿Qué le pasa?',
  'Word document': 'Documento de Word',
  Yesterday: 'Ayer',
  'Your note': 'Tu nota',
  Zip: 'Zip',
  'a video link': 'un enlace de vídeo',
  'answered in {n} s': 'respondió en {n} s',
  'at {time}': 'a las {time}',
  'just now': 'justo ahora',
  'low {temp}': 'mín. {temp}',
  'not saved': 'no guardado',
  'not sent': 'no enviado',
  'yesterday at {time}': 'ayer a las {time}',
  '{action} in {app}': '{action} en {app}',
  '{a} and {b}': '{a} y {b}',
  '{day} at {time}': '{day} a las {time}',
  '{error} Close it with the ✕ to ask about something else.':
    '{error} Ciérralo con la ✕ para preguntar otra cosa.',
  '{hours} {minutes} later': '{hours} {minutes} después',
  '{h} h later': '{h} h después',
  '{h} h {m} min later': '{h} h {m} min después',
  '{i} of {n} · {question}': '{i} de {n} · {question}',
  '{label} attached': '{label} adjunta',
  '{label}, available in a moment': '{label}, disponible en un momento',
  '{label}. Hide the sources': '{label}. Ocultar las fuentes',
  '{label}. Show the sources': '{label}. Mostrar las fuentes',
  '{lens} camera': 'Cámara {lens}',
  '{n} files': '{n} archivos',
  '{n} hours': '{n} horas',
  '{n} messages are waiting their turn.': '{n} mensajes esperan su turno.',
  '{n} messages, up to the latest.': '{n} mensajes, hasta el último.',
  '{n} min ago': 'hace {n} min',
  '{n} min later': '{n} min después',
  '{n} minutes': '{n} minutos',
  '{n} minutes ago': 'hace {n} minutos',
  '{reason}. {cam}': '{reason}. {cam}',
  '{span} later': '{span} después',
  '{status} · {n} s': '{status} · {n} s',
  '{type} · {name}': '{type} · {name}',
  '{who}, {when}: {text}': '{who}, {when}: {text}',
  '…and {n} more': '… y {n} más',
  'Listening for “{phrase}”': 'Escuchando «{phrase}»',
  '24 more European languages heard and translated into English (0.5 GB on Wi-Fi).':
    '24 idiomas europeos más se oyen y se traducen al inglés (0,5 GB con wifi).',
  '480p video (about 0.27 GB an hour) and fewer frames, for longer on one charge.':
    'Vídeo en 480p (unos 0,27 GB por hora) y menos fotogramas, para que dure más con una carga.',
  'A SearXNG address (https) used for online lookups; empty for none.':
    'Una dirección de SearXNG (https) para las búsquedas en línea; vacío para ninguna.',
  'A Sidekick keyboard with a microphone: tap it and speak to type in any app (switched on in the phone’s keyboard settings).':
    'Un teclado de Sidekick con micrófono: tócalo y habla para escribir en cualquier aplicación (se activa en los ajustes de teclado del teléfono).',
  'A card asks first each time Sidekick reads or uses another app or phone function; sending, sharing or deleting always asks, even when this is off.':
    'Una tarjeta pregunta antes cada vez que Sidekick lee o usa otra aplicación o función del teléfono; enviar, compartir o borrar siempre pregunta, aunque esto esté desactivado.',
  'A light tick on send, cancel and when listening starts.':
    'Un toque suave al enviar, cancelar y cuando empieza la escucha.',
  'A plugged-in USB camera or the phone camera.':
    'Una cámara USB conectada o la cámara del teléfono.',
  'A read-only copy of your contacts, for numbers and naming voices.':
    'Una copia de solo lectura de tus contactos, para números y para nombrar voces.',
  'A searchable memory copy of events; asking about your calendar works without it.':
    'Una copia de los eventos en la memoria, con búsqueda; preguntar por tu calendario funciona sin ella.',
  'A shortcut with that name in the Shortcuts app': 'Un atajo con ese nombre en la app Atajos',
  'Add a folder (the folder picker opens) or remove one by name.':
    'Añade una carpeta (se abre el selector de carpetas) o quita una por su nombre.',
  'Add a photo folder (the folder picker opens) or remove one by name.':
    'Añade una carpeta de fotos (se abre el selector de carpetas) o quita una por su nombre.',
  'Add and change events': 'Añadir y cambiar eventos',
  'Add files (the file picker opens) or remove one by name.':
    'Añade archivos (se abre el selector de archivos) o quita uno por su nombre.',
  'Add the Ask Sidekick tile.': 'Añade el mosaico «Preguntar a Sidekick».',
  'Add the Sidekick widget.': 'Añade el widget de Sidekick.',
  'Add the place you are at now, or remove one by name.':
    'Añade el lugar donde estás ahora o quita uno por su nombre.',
  'After a 5 s countdown, at once, or ask first.':
    'Tras una cuenta atrás de 5 s, de inmediato o preguntando antes.',
  'After you tap the mic, stop listening when you pause for a few seconds.':
    'Después de tocar el micrófono, deja de escuchar cuando haces una pausa de unos segundos.',
  'Alarms and timers': 'Alarmas y temporizadores',
  'All memories, people, facts, photos, video, settings and models.':
    'Todos los recuerdos, personas, datos, fotos, vídeos, ajustes y modelos.',
  'An encrypted backup file to keep, and restoring from one.':
    'Un archivo de copia de seguridad cifrado para guardar, y restaurar desde uno.',
  'An iPhone doesn’t let an app read the sound of another app or of a call, so I can’t subtitle what the phone is playing. Live captions can show what the microphone hears, so play it out loud next to the phone.':
    'Un iPhone no permite que una aplicación lea el sonido de otra aplicación o de una llamada, así que no puedo subtitular lo que reproduce el teléfono. Los subtítulos en directo pueden mostrar lo que oye el micrófono, así que reprodúcelo en voz alta junto al teléfono.',
  'Android asks before Sidekick may read what the phone is playing. You said no, so subtitles are off. Tap Start to be asked again.':
    'Android pregunta antes de que Sidekick pueda leer lo que reproduce el teléfono. Dijiste que no, así que los subtítulos están desactivados. Toca Iniciar para que vuelva a preguntar.',
  'Android gives the phone’s playing sound only to apps with the microphone permission. Allow the microphone for Sidekick, then tap Start.':
    'Android da el sonido que reproduce el teléfono solo a las aplicaciones con permiso de micrófono. Permite el micrófono a Sidekick y toca Iniciar.',
  'Android only': 'Solo Android',
  'Android’s Alarms & reminders permission, so nothing runs late.':
    'El permiso «Alarmas y recordatorios» de Android, para que nada se retrase.',
  'Answer about birthdays': 'Responder sobre cumpleaños',
  'Answer about your steps, distance, sleep, heart rate and workouts from the phone’s health data.':
    'Responde sobre tus pasos, distancia, sueño, frecuencia cardíaca y entrenamientos con los datos de salud del teléfono.',
  'Answer about your steps, distance, sleep, heart rate and workouts from the phone’s health data. Read when you ask; nothing is stored or sent.':
    'Responde sobre tus pasos, distancia, sueño, frecuencia cardíaca y entrenamientos con los datos de salud del teléfono. Se leen cuando preguntas; no se guarda ni se envía nada.',
  'Answer from your calendar and add or change events after you confirm.':
    'Responde con tu calendario y añade o cambia eventos después de que confirmes.',
  'Apple Health permission for each kind of data (asked the first time)':
    'Permiso de Apple Salud para cada tipo de datos (se pide la primera vez)',
  'Apple Home didn’t give me your home. Allow Sidekick under Settings → Privacy & Security → HomeKit, and check the home is set up in the Home app.':
    'Apple Casa no me dio tu casa. Permite Sidekick en Ajustes → Privacidad y seguridad → HomeKit y comprueba que la casa esté configurada en la app Casa.',
  'Apple Home refused that.': 'Apple Casa lo rechazó.',
  'Ask me, allow, or Wi-Fi only.': 'Preguntarme, permitir o solo con wifi.',
  'Audio for listening back (about 7 MB an hour of speech).':
    'Audio para volver a escuchar (unos 7 MB por hora de voz).',
  'Back up to Google Drive': 'Copia de seguridad en Google Drive',
  'Battery, storage and phone status': 'Batería, almacenamiento y estado del teléfono',
  'Battery, storage, memory, what is switched on (Bluetooth, Wi-Fi, sound, display), steps and screen time when you ask; read or copy the clipboard; ring the phone when you can’t find it.':
    'Batería, almacenamiento, memoria, lo que está activado (Bluetooth, wifi, sonido, pantalla), pasos y tiempo de pantalla cuando preguntas; leer o copiar el portapapeles; hacer sonar el teléfono si no lo encuentras.',
  'Calendar permission (asked the first time)': 'Permiso de calendario (se pide la primera vez)',
  'Call someone after you tap Call.': 'Llamar a alguien después de que toques Llamar.',
  'Call straight away (no dialler step)': 'Llamar directamente (sin pasar por el marcador)',
  'Camera frames remembered each second.': 'Fotogramas de la cámara que se recuerdan cada segundo.',
  'Camera, headphone or phone microphone.':
    'Micrófono de la cámara, de los auriculares o del teléfono.',
  'Captions need a newer version of the app.':
    'Los subtítulos necesitan una versión más reciente de la aplicación.',
  'Save, change and delete contacts (you confirm each one)':
    'Guardar, cambiar y borrar contactos (confirmas cada uno)',
  'Contacts permission (asked the first time)': 'Permiso de contactos (se pide la primera vez)',
  'Control playback': 'Controlar la reproducción',
  'Copy all your data to a folder you choose.': 'Copia todos tus datos en una carpeta que elijas.',
  'Delete what Sidekick learned of how you sound; it learns it again from your next questions.':
    'Borra lo que Sidekick aprendió de cómo suenas; lo vuelve a aprender con tus próximas preguntas.',
  'Delete what was read from your photos; it is read again, newest first.':
    'Borra lo que se leyó de tus fotos; se vuelve a leer, empezando por las más recientes.',
  'Do Not Disturb': 'No molestar',
  'Do Not Disturb access and "Modify system settings" (asked the first time)':
    'Acceso a «No molestar» y «Modificar ajustes del sistema» (se pide la primera vez)',
  'Download better AI models on Wi-Fi while charging and switch automatically.':
    'Descarga mejores modelos de IA con wifi mientras se carga y cambia automáticamente.',
  'Email (Gmail)': 'Correo (Gmail)',
  Event: 'Evento',
  'Events you ask for: added after a 5 s countdown, at once, or ask first (messages, emails and calls always wait for your tap).':
    'Eventos que pides: se añaden tras una cuenta atrás de 5 s, de inmediato o preguntando antes (los mensajes, correos y llamadas siempre esperan tu toque).',
  'Every remembered position and the town names on memories.':
    'Cada posición recordada y los nombres de localidad en los recuerdos.',
  'Everything from the last few minutes or hours, or from between two times.':
    'Todo lo de los últimos minutos u horas, o de entre dos momentos.',
  'Everything from the last hour.': 'Todo lo de la última hora.',
  'Everything from today.': 'Todo lo de hoy.',
  'Everything kept from notes, folders, calendar, contacts or notifications.':
    'Todo lo guardado de notas, carpetas, calendario, contactos o notificaciones.',
  'Face ID or the iPhone’s passcode to open Sidekick.':
    'Face ID o el código del iPhone para abrir Sidekick.',
  'Face, fingerprint or the phone’s PIN to open Sidekick.':
    'Rostro, huella o el PIN del teléfono para abrir Sidekick.',
  'Find my phone (rings for 30 s)': 'Encontrar mi teléfono (suena 30 s)',
  'Find numbers and email addresses for the people you name, and change or delete a contact after you confirm.':
    'Encuentra números y direcciones de correo de las personas que nombras, y cambia o borra un contacto después de que confirmes.',
  'Find photos and screenshots by what they show and the words in them.':
    'Encuentra fotos y capturas por lo que muestran y las palabras que contienen.',
  'Frees 0.7 GB; pictures already made stay.': 'Libera 0,7 GB; las imágenes ya creadas se quedan.',
  'Google Tasks': 'Google Tasks',
  'Google could not be reached. Check the internet and try again.':
    'No se pudo contactar con Google. Revisa internet e inténtalo de nuevo.',
  'Google does not recognise this build of Sidekick (its app name and signing key are not registered for Google sign-in), so it cannot connect. Builds from the store can.':
    'Google no reconoce esta versión de Sidekick (su nombre de aplicación y clave de firma no están registrados para el inicio de sesión con Google), así que no puede conectarse. Las versiones de la tienda sí pueden.',
  'Google sign-in failed, so it stays off.':
    'El inicio de sesión con Google falló, así que sigue desactivado.',
  'Google sign-in is not available on this phone.':
    'El inicio de sesión con Google no está disponible en este teléfono.',
  'Google sign-in is not set up in this build.':
    'El inicio de sesión con Google no está configurado en esta versión.',
  'Google sign-in was cancelled, so it stays off.':
    'Se canceló el inicio de sesión con Google, así que sigue desactivado.',
  'Headphones or the phone speaker.': 'Auriculares o el altavoz del teléfono.',
  Health: 'Salud',
  'Health Connect, and its permission for each kind of data (asked the first time)':
    'Health Connect y su permiso para cada tipo de datos (se pide la primera vez)',
  'Higher reads small text better but answers more slowly.':
    'Un valor más alto lee mejor el texto pequeño, pero responde más despacio.',
  'How fast answers are spoken, 50% to 200%.':
    'Con qué rapidez se dicen las respuestas, del 50 % al 200 %.',
  'I couldn’t reach Apple Home. Open the Home app and check the home and its hub (Apple TV or HomePod) are online.':
    'No pude conectar con Apple Casa. Abre la app Casa y comprueba que la casa y su centro (Apple TV o HomePod) estén en línea.',
  'I couldn’t reach your Home Assistant box. Check that the phone is on your home Wi-Fi and the address in Settings → Connections → Smart home is right.':
    'No pude conectar con tu Home Assistant. Comprueba que el teléfono esté en tu wifi de casa y que la dirección en Ajustes → Conexiones → Hogar inteligente sea correcta.',
  'In driving and walking mode, say who is calling and answer or decline when you say so.':
    'En el modo conducción y paseo, dice quién llama y contesta o rechaza cuando lo indicas.',
  'Keep photos you ask about, so later questions can look again.':
    'Guarda las fotos sobre las que preguntas, para que preguntas posteriores puedan volver a mirarlas.',
  'Keep the text of other apps’ notifications.':
    'Guarda el texto de las notificaciones de otras aplicaciones.',
  'Keep transcripts of what is said around you while listening.':
    'Guarda transcripciones de lo que se dice a tu alrededor mientras escucha.',
  'Keep your Sidekick to-dos and reminders in step with Google Tasks, both ways.':
    'Mantén tus tareas y recordatorios de Sidekick sincronizados con Google Tasks, en ambos sentidos.',
  'Keep your Sidekick to-dos and reminders in step with Google Tasks, both ways. Sends only the to-do titles, dates and done state.':
    'Mantén tus tareas y recordatorios de Sidekick sincronizados con Google Tasks, en ambos sentidos. Solo se envían los títulos, las fechas y el estado de hecho.',
  'Languages whose speech model is kept for interpreting.':
    'Idiomas cuyo modelo de voz se conserva para interpretar.',
  'Lets Sidekick add, read, tick off, change and delete reminders in the iPhone’s Reminders app; asked the first time you need it.':
    'Permite que Sidekick añada, lea, marque, cambie y borre recordatorios en la app Recordatorios del iPhone; se pide la primera vez que se necesita.',
  'Lets Sidekick change a contact’s number, email, name or company and delete a contact, each only after you confirm on a card; asked the first time you need it.':
    'Permite que Sidekick cambie el número, correo, nombre o empresa de un contacto y borre un contacto, siempre después de que confirmes en una tarjeta; se pide la primera vez que se necesita.',
  'Lets Sidekick change the screen brightness when you ask.':
    'Permite que Sidekick cambie el brillo de la pantalla cuando se lo pides.',
  'Lets Sidekick find and show your photos when you ask.':
    'Permite que Sidekick encuentre y muestre tus fotos cuando se lo pides.',
  'Lets Sidekick find the number or email of a person you name.':
    'Permite que Sidekick encuentre el número o correo de una persona que nombras.',
  'Lets Sidekick read and answer your messages and control music.':
    'Permite que Sidekick lea y responda tus mensajes y controle la música.',
  'Lets Sidekick read your calendar and change events after you confirm.':
    'Permite que Sidekick lea tu calendario y cambie eventos después de que confirmes.',
  'Lets Sidekick say where you are and what is near.':
    'Permite que Sidekick diga dónde estás y qué hay cerca.',
  'Lets Sidekick see how long each app was open, for screen time.':
    'Permite que Sidekick vea cuánto tiempo estuvo abierta cada aplicación, para el tiempo de pantalla.',
  'Lets Sidekick show reminders and answers that were waiting.':
    'Permite que Sidekick muestre recordatorios y respuestas que estaban esperando.',
  'Lets Sidekick start a call itself, after you confirm on a card.':
    'Permite que Sidekick inicie una llamada por sí mismo, después de que confirmes en una tarjeta.',
  'Lets Sidekick switch Do Not Disturb on and off when you ask.':
    'Permite que Sidekick active y desactive «No molestar» cuando se lo pides.',
  'Listen is on: it keeps what it usually keeps. These captions are not saved unless you tap Keep.':
    'Escuchar está activado: guarda lo que suele guardar. Estos subtítulos no se guardan salvo que toques Conservar.',
  'Listening pauses every day between the start and end times.':
    'La escucha se pausa cada día entre la hora de inicio y la de fin.',
  'Location track, named places and parking, kept on the phone.':
    'Recorrido de ubicación, lugares con nombre y aparcamiento, guardados en el teléfono.',
  'Look things up on Wikipedia and DuckDuckGo (sends only the question).':
    'Busca cosas en Wikipedia y DuckDuckGo (solo envía la pregunta).',
  'Look up contacts': 'Buscar contactos',
  'Make Sidekick the assistant this phone opens, in place of the built-in one.':
    'Haz de Sidekick el asistente que abre este teléfono, en lugar del integrado.',
  'Maps and directions': 'Mapas e indicaciones',
  'Media & Apple Music (asked the first time)':
    'Contenido multimedia y Apple Music (se pide la primera vez)',
  'Media & Apple Music, for songs in your music library (asked the first time)':
    'Contenido multimedia y Apple Music, para canciones de tu biblioteca de música (se pide la primera vez)',
  Messages: 'Mensajes',
  'Microphone permission is needed for captions.':
    'Se necesita permiso de micrófono para los subtítulos.',
  'Microphone permission is needed for captions. Android won’t ask again: allow it in the phone’s settings.':
    'Se necesita permiso de micrófono para los subtítulos. Android no volverá a preguntar: permítelo en los ajustes del teléfono.',
  'Minutes away before the lock asks again.':
    'Minutos fuera antes de que el bloqueo vuelva a pedirse.',
  'Motion & Fitness for steps (asked the first time)':
    'Movimiento y forma física para los pasos (se pide la primera vez)',
  'Music and media': 'Música y multimedia',
  'No photo reading on battery below this level.':
    'No se leen fotos con batería por debajo de este nivel.',
  'Not possible on iPhone: Apple doesn’t allow it': 'No es posible en iPhone: Apple no lo permite',
  'Notes of each conversation heard with Listen on.':
    'Notas de cada conversación oída con Escuchar activado.',
  'Notes you type for Sidekick to remember.': 'Notas que escribes para que Sidekick las recuerde.',
  'Nothing to subtitle.': 'Nada que subtitular.',
  'Notification access for reading and replying': 'Acceso a notificaciones para leer y responder',
  'Older memories are deleted automatically.':
    'Los recuerdos más antiguos se borran automáticamente.',
  'Only keep other people’s speech after they agree; Automatic follows the local law.':
    'Guardar el habla de otras personas solo si lo aceptan; Automático sigue la ley local.',
  'Open Sidekick on screen, then try again.': 'Abre Sidekick en pantalla y vuelve a intentarlo.',
  'Open Wi-Fi, Bluetooth, data and airplane switches':
    'Abrir los interruptores de wifi, Bluetooth, datos y modo avión',
  'Open apps by name': 'Abrir aplicaciones por nombre',
  'Open apps, torch, each volume, the ringer, Do Not Disturb, brightness, auto-rotate, the screen timeout, and "play X on Spotify".':
    'Abre aplicaciones, linterna, cada volumen, el timbre, «No molestar», brillo, giro automático, el tiempo de pantalla y «pon X en Spotify».',
  'Open apps, torch, each volume, the ringer, Do Not Disturb, brightness, auto-rotate, the screen timeout, and "play X on Spotify". Wi-Fi, Bluetooth, mobile data and airplane mode open their switch: Android doesn’t let apps flip them.':
    'Abre aplicaciones, linterna, cada volumen, el timbre, «No molestar», brillo, giro automático, el tiempo de pantalla y «pon X en Spotify». Wifi, Bluetooth, datos móviles y modo avión abren su interruptor: Android no deja que las aplicaciones los cambien.',
  'Open directions': 'Abrir indicaciones',
  'Open the common apps by name, the torch and the screen brightness, and "play X on Spotify" or "on YouTube": the app opens at the search, and a song from your music library plays at once. iPhone lets apps change nothing else of the phone or see which apps are installed; asked for another switch, Sidekick says where it is.':
    'Abre las aplicaciones habituales por nombre, la linterna y el brillo de pantalla, y «pon X en Spotify» o «en YouTube»: la aplicación se abre en la búsqueda y una canción de tu biblioteca de música suena al instante. iPhone no deja que las aplicaciones cambien nada más del teléfono ni vean qué aplicaciones hay instaladas; si pides otro interruptor, Sidekick dice dónde está.',
  'Order a ride (Uber with the destination set; Bolt, Lyft, FREENOW open ready), navigate with Waze, and search YouTube, Spotify, Amazon, the Play Store, Maps or the web.':
    'Pedir un viaje (Uber con el destino indicado; Bolt, Lyft y FREENOW se abren listos), navegar con Waze y buscar en YouTube, Spotify, Amazon, Play Store, Mapas o la web.',
  'Order a ride (Uber with the destination set; Bolt, Lyft, FREENOW open ready), navigate with Waze, and search YouTube, Spotify, Amazon, the Play Store, Maps or the web. You finish in that app.':
    'Pedir un viaje (Uber con el destino indicado; Bolt, Lyft y FREENOW se abren listos), navegar con Waze y buscar en YouTube, Spotify, Amazon, Play Store, Mapas o la web. Terminas en esa aplicación.',
  'Order a ride (Uber with the destination set; Lyft opens ready), navigate with Waze, and search YouTube, Spotify, Amazon, Maps or the web.':
    'Pedir un viaje (Uber con el destino indicado; Lyft se abre listo), navegar con Waze y buscar en YouTube, Spotify, Amazon, Mapas o la web.',
  'Order a ride (Uber with the destination set; Lyft opens ready), navigate with Waze, and search YouTube, Spotify, Amazon, Maps or the web. You finish in that app.':
    'Pedir un viaje (Uber con el destino indicado; Lyft se abre listo), navegar con Waze y buscar en YouTube, Spotify, Amazon, Mapas o la web. Terminas en esa aplicación.',
  'Other apps': 'Otras aplicaciones',
  'Phone controls': 'Controles del teléfono',
  'Phone info': 'Información del teléfono',
  'Phone permission for straight-away calls (asked the first time)':
    'Permiso de teléfono para llamadas directas (se pide la primera vez)',
  'Photos you take in Sidekick also go to the phone’s own photos.':
    'Las fotos que haces en Sidekick también van a las fotos del teléfono.',
  'Physical activity for steps and Usage access for screen time (asked the first time)':
    'Actividad física para los pasos y acceso de uso para el tiempo de pantalla (se pide la primera vez)',
  'Pick which photos Sidekick may see (the phone’s own picker opens).':
    'Elige qué fotos puede ver Sidekick (se abre el selector del teléfono).',
  "Play from your music library, and play, pause, skip and say what's playing in Apple's Music app.":
    'Reproduce desde tu biblioteca de música y reproduce, pausa, salta y di qué suena en la app Música de Apple.',
  "Play from your music library, and play, pause, skip and say what's playing in Apple's Music app. Other apps can't be controlled on iPhone.":
    'Reproduce desde tu biblioteca de música y reproduce, pausa, salta y di qué suena en la app Música de Apple. Otras aplicaciones no se pueden controlar en iPhone.',
  'Play songs, albums and podcasts by name': 'Reproducir canciones, álbumes y pódcast por nombre',
  "Play, pause, skip, jump ahead or back, and tell you what's playing.":
    'Reproduce, pausa, salta, avanza o retrocede y te dice qué suena.',
  'Propose to-dos, events and reminders from what is said (each waits for approval).':
    'Propone tareas, eventos y recordatorios a partir de lo que se dice (cada uno espera tu aprobación).',
  'RSS or Atom feeds (https) read for news questions.':
    'Se leen feeds RSS o Atom (https) para preguntas de noticias.',
  'Read a message aloud and wait for yes before it sends.':
    'Lee un mensaje en voz alta y espera un sí antes de enviarlo.',
  'Read and copy the clipboard': 'Leer y copiar el portapapeles',
  'Read documents, spreadsheets and PDFs in folders and files you pick.':
    'Lee documentos, hojas de cálculo y PDF de las carpetas y archivos que elijas.',
  'Read health data when asked': 'Leer datos de salud cuando se pida',
  'Read my calendar': 'Leer mi calendario',
  'Read new messages as they arrive.': 'Lee los mensajes nuevos según llegan.',
  'Read new messages when asked': 'Leer mensajes nuevos cuando se pida',
  'Read new photos a little at a time on battery too (off: only while charging).':
    'Lee fotos nuevas poco a poco también con batería (desactivado: solo mientras carga).',
  'Read notifications when asked': 'Leer notificaciones cuando se pida',
  'Read texts and send them directly (when Sidekick is your assistant)':
    'Leer SMS y enviarlos directamente (cuando Sidekick es tu asistente)',
  'Read your notifications to you when you ask.': 'Te lee tus notificaciones cuando se lo pides.',
  'Read your notifications to you when you ask. Nothing is kept unless you turn on the memory source.':
    'Te lee tus notificaciones cuando se lo pides. No se guarda nada salvo que actives la fuente de memoria.',
  'Read, search and draft mail in your own mailbox (IMAP and SMTP); Android only.':
    'Lee, busca y redacta correo en tu propio buzón (IMAP y SMTP); solo Android.',
  'Reads what this phone plays, on the phone; nothing is saved unless you tap Keep. Calls, and apps that block capture (most paid video and music apps), stay silent here. Use split screen to watch while you read.':
    'Lee lo que reproduce este teléfono, en el propio teléfono; no se guarda nada salvo que toques Conservar. Las llamadas y las aplicaciones que bloquean la captura (la mayoría de las de vídeo y música de pago) quedan en silencio aquí. Usa la pantalla dividida para ver mientras lees.',
  'Recent frames looked at for a question.':
    'Fotogramas recientes que se miraron para una pregunta.',
  'Recommended for this phone, or a fixed model.':
    'Recomendado para este teléfono, o un modelo fijo.',
  Reminder: 'Recordatorio',
  'Reply from Sidekick (through the notification)':
    'Responder desde Sidekick (a través de la notificación)',
  Rides: 'Viajes',
  'Rolling camera video (about 0.5 GB an hour).':
    'Vídeo continuo de la cámara (unos 0,5 GB por hora).',
  'Run my automations by name': 'Ejecutar mis automatizaciones por nombre',
  'Run your own Tasker tasks by name.': 'Ejecuta tus propias tareas de Tasker por nombre.',
  'Run your own shortcuts from the Shortcuts app by name.':
    'Ejecuta tus propios atajos de la app Atajos por nombre.',
  'Say answers out loud.': 'Di las respuestas en voz alta.',
  'Say what is about to be added and wait for yes.': 'Di qué se va a añadir y espera un sí.',
  "Say what's playing": 'Decir qué suena',
  'Screen brightness, rotation and timeout': 'Brillo, rotación y tiempo de espera de la pantalla',
  'Screen time per app': 'Tiempo de pantalla por aplicación',
  'Search and Waze': 'Búsqueda y Waze',
  'Send emails from Sidekick': 'Enviar correos desde Sidekick',
  'Send emails you approve from your Gmail account.':
    'Envía correos que apruebas desde tu cuenta de Gmail.',
  'Send emails you approve from your Gmail account. Sidekick cannot read your mail.':
    'Envía correos que apruebas desde tu cuenta de Gmail. Sidekick no puede leer tu correo.',
  'Set alarms and timers': 'Poner alarmas y temporizadores',
  'Set alarms and timers in your Clock app.': 'Pon alarmas y temporizadores en tu app Reloj.',
  'Show what is said on the main screen while listening (display only).':
    'Muestra lo que se dice en la pantalla principal mientras escucha (solo visualización).',
  'Shown here only. Nothing is saved unless you tap Keep.':
    'Se muestra solo aquí. No se guarda nada salvo que toques Conservar.',
  'Sign in with Google': 'Iniciar sesión con Google',
  'Sign in with Google the first time you send':
    'Inicia sesión con Google la primera vez que envíes',
  'Small app fixes on Wi-Fi, without an App Store update.':
    'Pequeñas correcciones de la aplicación por wifi, sin actualización de la App Store.',
  'Small app updates on Wi-Fi; off means the app never contacts Expo.':
    'Pequeñas actualizaciones de la aplicación por wifi; desactivado significa que la aplicación nunca contacta con Expo.',
  'Space left free for the phone.': 'Espacio que se deja libre para el teléfono.',
  'Speech Recognition permission is needed for captions.':
    'Se necesita el permiso de reconocimiento de voz para los subtítulos.',
  'Speech models are not downloaded yet.': 'Los modelos de voz aún no se han descargado.',
  'Spoken answers, read-back and bigger buttons when driving or walking.':
    'Respuestas habladas, lectura en voz alta y botones más grandes al conducir o caminar.',
  'Spoken answers, read-back and bigger buttons.':
    'Respuestas habladas, lectura en voz alta y botones más grandes.',
  'Start directions in your maps app.': 'Inicia las indicaciones en tu app de mapas.',
  'Steps (from the phone’s step counter)': 'Pasos (del contador de pasos del teléfono)',
  'Still frames from the camera.': 'Fotogramas fijos de la cámara.',
  'Stop reading new photos and files for now.': 'Dejar de leer fotos y archivos nuevos por ahora.',
  'Subtitles for playing audio need Android 10 or later.':
    'Los subtítulos del audio en reproducción requieren Android 10 o posterior.',
  'Subtitles for what the phone is playing need Android 10 or later. Live captions can show what the microphone hears instead.':
    'Los subtítulos de lo que reproduce el teléfono requieren Android 10 o posterior. Los subtítulos en vivo pueden mostrar en su lugar lo que oye el micrófono.',
  'Subtitles: {from} → {to}': 'Subtítulos: {from} → {to}',
  'Subtitles: {name}': 'Subtítulos: {name}',
  'Suggest saving facts about health, beliefs, sexuality, politics or money.':
    'Sugiere guardar datos sobre salud, creencias, sexualidad, política o dinero.',
  'Suggest the local language when you are in another country, and get it on Wi-Fi.':
    'Sugiere el idioma local cuando estás en otro país y lo descarga por wifi.',
  'Switch lights, heating and other devices through Apple Home (iPhone) or your own Home Assistant box on your Wi-Fi.':
    'Controla luces, calefacción y otros dispositivos mediante Apple Casa (iPhone) o tu propio Home Assistant en tu wifi.',
  'Sync with Google Tasks': 'Sincronizar con Google Tasks',
  'Tasker, with Preferences → Misc → Allow External Access turned on':
    'Tasker, con Preferencias → Varios → Permitir acceso externo activado',
  'Tell me with a notification when a task finishes or needs me while Sidekick is not open.':
    'Avísame con una notificación cuando una tarea termine o me necesite mientras Sidekick no está abierto.',
  'That address answered, but not as Home Assistant. Check the address in Settings → Connections → Smart home.':
    'Esa dirección respondió, pero no como Home Assistant. Revisa la dirección en Ajustes → Conexiones → Hogar inteligente.',
  'The address and access token of your Home Assistant box; entered on the Smart home page.':
    'La dirección y el token de acceso de tu Home Assistant; se introducen en la página Hogar inteligente.',
  'The language of the app’s text and of answers; Recommended follows the phone.':
    'El idioma de los textos de la aplicación y de las respuestas; Recomendado sigue al teléfono.',
  'The live camera keeps remembering with the screen off.':
    'La cámara en vivo sigue recordando con la pantalla apagada.',
  'The natural voice or the phone’s own voice.': 'La voz natural o la propia voz del teléfono.',
  'The optional 0.7 GB model for making pictures; its terms are shown first.':
    'El modelo opcional de 0,7 GB para crear imágenes; sus condiciones se muestran antes.',
  'The servers, user name and app password of your mailbox; entered on the Mail page.':
    'Los servidores, el nombre de usuario y la contraseña de aplicación de tu buzón; se introducen en la página Correo.',
  'The small pictures that stay after stills are deleted.':
    'Las imágenes pequeñas que se quedan después de borrar los fotogramas fijos.',
  'The {language} speech model isn’t on this phone yet. Open the interpreter for {language} once to download it, then come back.':
    'El modelo de voz de {language} aún no está en este teléfono. Abre el intérprete de {language} una vez para descargarlo y vuelve.',
  'Things Sidekick does by itself; pause, resume or delete one by name.':
    'Cosas que Sidekick hace por sí mismo; pausa, reanuda o borra una por nombre.',
  'Time each chip again on the next question and use the fastest.':
    'Vuelve a medir cada chip en la siguiente pregunta y usa el más rápido.',
  'To-do': 'Tarea',
  Torch: 'Linterna',
  'Use memories but save nothing until you leave it (or restart).':
    'Usa los recuerdos, pero no guarda nada hasta que salgas (o reinicies).',
  'Volume and ringer': 'Volumen y timbre',
  'What you say to start a question.': 'Lo que dices para empezar una pregunta.',
  'WhatsApp, Messages, Telegram, Signal: read new messages, reply from the chat, start new conversations.':
    'WhatsApp, Mensajes, Telegram, Signal: lee mensajes nuevos, responde desde el chat y empieza conversaciones nuevas.',
  'When listening pauses (24-hour time).': 'Cuándo se pausa la escucha (formato de 24 horas).',
  'When listening starts again (24-hour time).':
    'Cuándo vuelve a empezar la escucha (formato de 24 horas).',
  'Where new notes are kept: in Sidekick, or handed to a notes app on your phone.':
    'Dónde se guardan las notas nuevas: en Sidekick o entregadas a una aplicación de notas de tu teléfono.',
  'Where new reminders and to-dos are kept: Sidekick’s own list, or the iPhone’s Reminders app.':
    'Dónde se guardan los recordatorios y tareas nuevos: la lista propia de Sidekick o la app Recordatorios del iPhone.',
  'Where the phone was while Sidekick was open, kept on the phone.':
    'Dónde estuvo el teléfono mientras Sidekick estaba abierto, guardado en el teléfono.',
  'Which side of the phone films.': 'Qué lado del teléfono graba.',
  'Who called and missed calls (when Sidekick is your assistant)':
    'Quién llamó y llamadas perdidas (cuando Sidekick es tu asistente)',
  'With other people: nothing around you is transcribed or kept.':
    'Con otras personas: nada de lo que te rodea se transcribe ni se guarda.',
  'Write new messages (opens the app ready to send)':
    'Escribir mensajes nuevos (abre la aplicación lista para enviar)',
  'Write what each stored frame shows while idle, so later questions work.':
    'Escribe lo que muestra cada fotograma guardado mientras está inactivo, para que las preguntas posteriores funcionen.',
  'Your Home Assistant box refused that.': 'Tu Home Assistant rechazó eso.',
  'Your Home Assistant box refused the access token. Make a new long-lived access token there and enter it in Settings → Connections → Smart home.':
    'Tu Home Assistant rechazó el token de acceso. Crea allí un nuevo token de acceso de larga duración e introdúcelo en Ajustes → Conexiones → Hogar inteligente.',
  'Your automations': 'Tus automatizaciones',
  today: 'hoy',
  tomorrow: 'mañana',
  yesterday: 'ayer',
  'Search the web': 'Buscar en la web',
  'Ask Sidekick about this page': 'Preguntar a Sidekick sobre esta página',
  'Tap a result and I will read it for you.': 'Toca un resultado y lo leeré por ti.',
  'Reading this page for your question…': 'Leyendo esta página para tu pregunta…',
  'This page asks for a check. You can complete it here yourself, or close this window and carry on without the web answer.':
    'Esta página pide una comprobación. Puedes completarla tú aquí, o cerrar esta ventana y seguir sin la respuesta de la web.',
  'This page asks for a check. Go back and open another result.':
    'Esta página pide una comprobación. Vuelve y abre otro resultado.',
  'Your question about this page': 'Tu pregunta sobre esta página',
  'Sidekick reads a page only when you tap this, on your phone.':
    'Sidekick lee una página solo cuando tocas esto, en tu teléfono.',
  'There is nothing to open.': 'No hay nada que abrir.',
  'There is nothing to read on this page. Open another page.':
    'No hay nada que leer en esta página. Abre otra página.',
  'I could not read this page. Try again, or open another.':
    'No pude leer esta página. Inténtalo de nuevo o abre otra.',
  Back: 'Atrás',
  Forward: 'Adelante',
  Reload: 'Recargar',
  Loading: 'Cargando',
  'Open in your browser': 'Abrir en tu navegador',
  'Working hours': 'Horario laboral',
  'Working hours start': 'Inicio del horario laboral',
  'Working hours end': 'Fin del horario laboral',
  'Free time in your calendar is looked for within these hours on weekdays.':
    'El tiempo libre del calendario se busca dentro de este horario entre semana.',
  'When your working day starts (24-hour time).':
    'Cuándo empieza tu jornada laboral (formato de 24 horas).',
  'When your working day ends (24-hour time).':
    'Cuándo termina tu jornada laboral (formato de 24 horas).',
  'Call from {name}': 'Llamada de {name}',
  'Someone is calling': 'Alguien está llamando',
  'Say who’s calling': 'Decir quién llama',
  'Says the caller’s name aloud when the phone rings, never during another call.':
    'Dice en voz alta el nombre de quien llama cuando suena el teléfono, nunca durante otra llamada.',
  'Picture credit: {credit}. Opens its page': 'Crédito de la imagen: {credit}. Abre su página',
  'Picture: {title}': 'Imagen: {title}',
  'Pictures in answers': 'Imágenes en las respuestas',
  'Show the picture of the Wikipedia article an answer used, with its author and licence (Online lookup on; off saves data).':
    'Muestra la imagen del artículo de Wikipedia que usó una respuesta, con su autor y licencia (búsqueda en línea activada; desactivado ahorra datos).',
  'The live camera is off, so I can’t see anything right now. Tap the camera button to take a photo, or switch Seeing on in Context (top right), then ask again.':
    'La cámara en directo está apagada, así que ahora mismo no puedo ver nada. Toca el botón de la cámara para hacer una foto, o activa «Vista» en «Contexto» (arriba a la derecha), y vuelve a preguntar.',
  'Switch Seeing on in Context (top right) to turn the camera on.':
    'Activa «Vista» en «Contexto» (arriba a la derecha) para encender la cámara.',
  'Switch Seeing on in Context (top right) so I can see.':
    'Activa «Vista» en «Contexto» (arriba a la derecha) para que pueda ver.',
  'On iPhone the live camera works while Sidekick is open: switch Seeing on in Context (top right), then ask what it sees or ask it to watch for something. iPhone apps can’t film in the background, so nothing is recorded while it is closed and there is no video; what the camera saw while open is kept as pictures in your memory (not while Off the record). A photo you take is kept if Remember photos is on.':
    'En el iPhone, la cámara en directo funciona mientras Sidekick está abierto: activa «Vista» en «Contexto» (arriba a la derecha) y luego pregunta qué ve o pídele que esté atenta a algo. Las apps de iPhone no pueden grabar en segundo plano, así que no se graba nada mientras está cerrada y no hay vídeo; lo que la cámara vio con la app abierta se guarda como imágenes en tu memoria (no con «Confidencial»). Una foto que hagas se guarda si «Recordar fotos» está activado.',
  'This iPhone has too little memory to watch with the camera while I answer. Ask what I see instead, with Seeing on in Context.':
    'Este iPhone tiene muy poca memoria para vigilar con la cámara mientras respondo. Pregunta qué veo, con «Vista» activado en «Contexto».',
  'I won’t help find where a private person lives, or other private details about someone. I haven’t searched for it.':
    'No ayudo a averiguar dónde vive una persona particular ni otros datos privados de nadie. No he buscado nada.',
  'I couldn’t check that search, so I haven’t sent it. Please ask again.':
    'No he podido comprobar esa búsqueda, así que no la he enviado. Pregúntamelo otra vez.',
  'That isn’t saved on this phone, and it isn’t something the web would have, so I haven’t searched for it.':
    'Eso no está guardado en este teléfono y no es algo que esté en internet, así que no lo he buscado.',
  'Saved on this phone: “{note}”': 'Guardado en este teléfono: «{note}»',
  'I won’t search for that.': 'No voy a buscar eso.',
  'For well-known people, I could answer with the Wikipedia download in Settings → Offline knowledge.':
    'Sobre personas conocidas, podría responder con la descarga de Wikipedia en Ajustes → Conocimiento sin conexión.',
  '{name} is in your contacts, with no address saved.':
    '{name} está en tus contactos, pero sin dirección guardada.',
  'It won’t go back by itself at {time}. Switch it back yourself, or ask me for a reminder.':
    'No volverá a cambiar por sí solo a las {time}. Vuelve a cambiarlo tú o pídeme un recordatorio.',
  'Your phone hides what some notifications say from me ({apps}). Open the app to read them.':
    'Tu teléfono me oculta lo que dicen algunas notificaciones ({apps}). Abre la aplicación para leerlas.',
  'every day': 'todos los días',
  'Monday to Friday': 'de lunes a viernes',
  'every month': 'todos los meses',
  'every year': 'todos los años',
  'every month on day {n}': 'todos los meses, el día {n}',
  'every week: {day}': 'cada semana: {day}',
  'first {when}': 'la primera vez {when}',
  'Sends {when}': 'Se envía: {when}',
  'Set up this routine?': '¿Configurar esta rutina?',
  'until {when}': 'hasta el {when}',
  '(or its last day)': '(o el último día)',
  'no day or time, so I won’t remind you': 'sin día ni hora, así que no te avisaré',
  'This version of Sidekick can’t see your call history.':
    'Esta versión de Sidekick no puede ver tu historial de llamadas.',
  'With notification access, under Settings → Connections → Notifications, I can read out missed-call notifications. Your Phone app has the full list.':
    'Con acceso a las notificaciones (Ajustes → Conexiones → Notificaciones), puedo leerte las notificaciones de llamadas perdidas. La lista completa está en tu aplicación Teléfono.',
  'I see no notification from your phone app that answers this. Your Phone app has the full list.':
    'No veo ninguna notificación de tu aplicación de teléfono que responda a esto. La lista completa está en tu aplicación Teléfono.',
  'Your phone app’s notifications show:':
    'Las notificaciones de tu aplicación de teléfono muestran:',
  'This version of Sidekick can’t see your call history, so I can’t tell who rang last. Tell me who to call.':
    'Esta versión de Sidekick no puede ver tu historial de llamadas, así que no sé quién llamó el último. Dime a quién llamo.',
  'Sidekick can get things wrong. Check anything important.':
    'Sidekick puede equivocarse. Comprueba todo lo importante.',
};

export default table;
