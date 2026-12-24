// What people write to Dewey in Arabic, Spanish, French, Hindi, Portuguese and Chinese,
// turned into the English he already understands: "¿alguien tiene Rayuela?" becomes
// "anyone have Rayuela", "sí" becomes "yes". The commands themselves are read in one
// place (invite.js, find.js, parse.js…), in English and Hebrew.
//
// Every word a message tells people to write (the quoted ones in es.js, fr.js…) has to be
// here. Patterns see the text without accents or capitals (see fold), and are tried in
// order, so a fixed phrase goes before one that takes a name.

const ARABIC = { أ: 'ا', إ: 'ا', آ: 'ا', ى: 'ي', ة: 'ه' };
const DIGITS = /[٠-٩۰-۹०-९０-９]/g;
const ascii = (d) => String((d.charCodeAt(0) - (d >= '０' ? 0xff10 : d >= '۰' && d <= '۹' ? 0x6f0 : d >= '०' && d <= '९' ? 0x966 : 0x660)));

// Same length as the text, so a name can be cut out of the original afterwards.
const fold = (text) => [...text].map((c) => {
  if (ARABIC[c]) return ARABIC[c];
  if (c === 'ँ') return 'ं';
  if (c === '’' || c === '‘') return "'";
  const base = c.normalize('NFD')[0].toLowerCase();
  return base.length === c.length && /[a-z]/.test(base) ? base : c;
}).join('');

const HI = {
  es: String.raw`(?:(?:hola|buenas|oye)[\s,!]*)?(?:dewey[\s,!]*)?`,
  fr: String.raw`(?:(?:bonjour|salut|coucou)[\s,!]*)?(?:dewey[\s,!]*)?(?:est-ce que? ?'?)?`,
  pt: String.raw`(?:(?:oi|ola|e ai)[\s,!]*)?(?:dewey[\s,!]*)?`,
  ar: String.raw`(?:(?:مرحبا|اهلا|هلا)[\s,،!]*)?(?:ديوي[\s,،!]*)?`,
  hi: String.raw`(?:(?:नमस्ते|हाय|हैलो)[\s,!]*)?(?:ड्यूई[\s,!]*)?(?:क्या\s+)?`,
  zh: String.raw`(?:(?:你好|您好|嗨)[\s,，!！]*)?(?:dewey[\s,，!！]*)?(?:请问)?`,
};
const NUMS = String.raw`(\d+(?:\s*(?:,|、|，|y|et|e|و|और|和)\s*\d+)*)`;

// [what it means, how it's said]
const WORDS = {
  es: [
    ['hi', String.raw`(?:hola|buenas|buenos dias|buenas tardes|buenas noches)(?:[\s,]+dewey)?`],
    ['yes', String.raw`si|si por favor|claro|claro que si|vale|dale|de acuerdo|bueno|por favor|pidelo|correcto|agregalos?|agregar|todos|si,? todos`],
    ['no thanks', String.raw`no,? gracias|dejalo|no importa|nada`],
    ['none', String.raw`ninguno|ninguna|omitir|omitelos?`],
    ['thanks', String.raw`gracias|muchas gracias`],
    ['cancel', String.raw`cancelar|cancela`],
    ['undo', String.raw`deshacer|deshaz`],
    ['find', String.raw`(?:buscar|busco|quiero|encontrar|pedir prestado)(?: un)? libro|buscar|pedir prestado`],
    ['lend', String.raw`prestar(?: (?:mis |unos )?libros)?|agregar (?:mis )?libros|compartir (?:mis )?libros`],
    ['books', String.raw`(?:los |ver (?:los )?|que )?libros(?: (?:hay|disponibles|tienen))?|que (?:hay|puedo pedir prestado|libros hay|libros puedo pedir(?: prestados)?)|explorar`],
    ['more', String.raw`mas|ver mas|mas libros|siguientes?`],
    ['new link', String.raw`(?:nuevo enlace|enlace nuevo)`],
    ['invite', String.raw`(?:(?:quiero|como puedo|puedo) )?(?:invitar|invita|agregar|sumar)(?: a)?(?: (?:un|mis|mas|unos))? amig[oa]s?|invitar|invita|invitacion`],
    ['invite to $1', String.raw`(?:invitar|invita|invitacion) (?:al grupo|a|al) (.+?)`],
    ['start a group', String.raw`(?:quiero )?(?:crear|crea|abrir|empezar) (?:un )?(?:nuevo )?(?:grupo|club)(?: (?:de lectura|nuevo))?`],
    ['start a group for $1', String.raw`(?:quiero )?(?:crear|crea|abrir|empezar) (?:un )?(?:nuevo )?(?:grupo|club)(?: de lectura)?(?: (?:para|llamado|con el nombre(?: de)?))? (.+?)`],
    ['friends', String.raw`(?:mis )?(?:amigos|grupos|amigos y grupos)`],
    ['remove $1', String.raw`(?:quitar|quita|eliminar) (?:a )?(\D.*?)`],
    ['leave $1', String.raw`(?:salir|salirme|sal) del? (?:grupo )?(.+?)`],
    ['link', String.raw`(?:mi )?(?:enlace|estante)|entrar`],
    ['help', String.raw`ayuda|que puedes hacer`],
    ['card', String.raw`(?:guardar (?:mi |una )?)?tarjeta`],
    ['deposit $1', String.raw`(?:pedir (?:un )?)?deposito (?:de )?[$€]?\s*(\d+(?:[.]\d+)?)\s*[$€]?`],
    ['deposit', String.raw`(?:pedir (?:un )?)?deposito`],
    ['never returned it', String.raw`.*\b(?:no|nunca) (?:me )?(?:lo )?(?:ha |han )?(?:devolvio|devuelto|devolvieron|volvio)\b.*`],
    ['disconnect', String.raw`desconectar|desconecta`],
    ['whatsapp only', String.raw`(?:solo|solamente|unicamente) (?:por |en |el )?whats ?app|whats ?app (?:solo|solamente|nada mas)`],
    ['email only', String.raw`(?:solo|solamente|unicamente) (?:por |en |el )?(?:correo|e-?mail|mail)(?: electronico)?|(?:correo|e-?mail|mail)(?: electronico)? (?:solo|solamente|nada mas)`],
    ['whatsapp and email', String.raw`whats ?app y (?:correo|e-?mail|mail)(?: electronico)?|(?:correo|e-?mail|mail)(?: electronico)? y whats ?app`],
    ['stop', String.raw`parar|para|alto|detener`],
    ['start', String.raw`activar|reactivar`],
    ['no $1', String.raw`(?:omitir|omite|quitar|quita|sin) (?:el |los )?${NUMS}`],
    ['yes $1', String.raw`(?:si|agregar|agrega) (?:el |los )?${NUMS}`],
    ['$1 yes', String.raw`${NUMS} si`],
    ['$1 is $2', String.raw`(?:el )?(\d+) (?:es|seria|deberia ser) (.{2,}?)`],
    ['anyone have $1', String.raw`${HI.es}(?:alguien|quien) (?:tiene|tendra|tendria) (?:el libro )?(.+?)`],
    ['anyone have $1', String.raw`${HI.es}(?:estoy buscando|busco|buscar|busca|encontrar) (?:el libro )?(.+?)`],
    ['anyone have $1', String.raw`${HI.es}(?:quiero|quisiera|me gustaria|puedo) (?:leer|pedir prestad[oa]|pedir) (?:el libro )?(.+?)`],
  ],
  fr: [
    ['hi', String.raw`(?:bonjour|salut|coucou|bonsoir)(?:[\s,]+dewey)?`],
    ['yes', String.raw`oui|oui,? merci|oui,? s'il (?:vous|te) plait|ouais|d'accord|bien sur|s'il (?:vous|te) plait|volontiers|tous|toutes|oui,? tous|c'est (?:ca|bon)|ajoute[rz]?(?:-les)?`],
    ['no thanks', String.raw`non,? merci|laisse[rz]?|laissez tomber|laisse tomber|rien|tant pis`],
    ['no', String.raw`non|nan`],
    ['none', String.raw`aucun|aucune|ignorer|passer`],
    ['thanks', String.raw`merci|merci beaucoup`],
    ['undo', String.raw`annuler|annule[rz]?`],
    ['find', String.raw`(?:chercher|je cherche|trouver|emprunter)(?: un)? livre|chercher|emprunter`],
    ['lend', String.raw`preter(?: (?:mes |des )?livres)?|ajouter (?:mes |des )?livres|partager (?:mes )?livres`],
    ['books', String.raw`(?:les |voir (?:les )?|quels )?livres(?: (?:disponibles|a emprunter))?|qu'est-ce que je peux emprunter|que puis-je emprunter|parcourir`],
    ['more', String.raw`suite|la suite|plus|encore|voir plus|plus de livres|suivants?`],
    ['new link', String.raw`nouveau lien`],
    ['invite', String.raw`(?:(?:je veux|comment|puis-je|je peux) )?(?:inviter|ajouter)(?: (?:un|une|des|mes))? ami[es]*|inviter|invitation|invite[rz]?`],
    ['invite to $1', String.raw`(?:inviter|invitation|invitez) (?:dans le groupe|au groupe|dans|a) (.+?)`],
    ['start a group', String.raw`(?:je veux )?(?:creer|creez|cree|ouvrir) (?:un )?(?:nouveau )?(?:groupe|club)(?: de lecture)?`],
    ['start a group for $1', String.raw`(?:je veux )?(?:creer|creez|cree|ouvrir) (?:un )?(?:nouveau )?(?:groupe|club)(?: de lecture)?(?: (?:pour|nomme|appele|du nom de))? (.+?)`],
    ['friends', String.raw`(?:mes )?(?:amis|groupes|amis et groupes)`],
    ['remove $1', String.raw`(?:retirer|retirez|supprimer|enlever) (\D.*?)`],
    ['leave $1', String.raw`(?:quitter|quittez) (?:le groupe )?(.+?)`],
    ['link', String.raw`(?:mon )?(?:lien|etagere)|mon etagere|connexion`],
    ['help', String.raw`aide|que (?:peux-tu|pouvez-vous) faire`],
    ['card', String.raw`(?:enregistrer (?:ma |une )?)?carte`],
    ['deposit $1', String.raw`(?:demander (?:une )?)?(?:caution|depot) (?:de )?[$€]?\s*(\d+(?:[.]\d+)?)\s*[$€]?`],
    ['deposit', String.raw`(?:demander (?:une )?)?(?:caution|depot)`],
    ['never returned it', String.raw`.*\b(?:pas|jamais)(?: ete)? (?:rendu|revenu|rapporte)\b.*`],
    ['disconnect', String.raw`deconnecter|deconnectez`],
    ['whatsapp only', String.raw`(?:seulement|uniquement|que) (?:par |sur )?whats ?app|whats ?app (?:seulement|uniquement)`],
    ['email only', String.raw`(?:seulement|uniquement|que) (?:par |sur )?(?:e-?mails?|mails?|courriel)|(?:e-?mails?|mails?|courriel) (?:seulement|uniquement)`],
    ['whatsapp and email', String.raw`whats ?app et(?: par)? (?:e-?mails?|mails?|courriel)|(?:e-?mails?|mails?|courriel) et(?: par)? whats ?app`],
    ['stop', String.raw`arreter|arretez|arrete`],
    ['start', String.raw`activer|reactiver`],
    ['no $1', String.raw`(?:non|sans|ignorer|passer|retirer|pas) (?:le |les )?${NUMS}`],
    ['yes $1', String.raw`(?:oui|ajoute[rz]?) (?:le |les )?${NUMS}`],
    ['$1 no', String.raw`${NUMS} non`],
    ['$1 yes', String.raw`${NUMS} oui`],
    ['$1 is $2', String.raw`(?:le )?(\d+),? (?:est|c'est|serait) (.{2,}?)`],
    ['anyone have $1', String.raw`${HI.fr}(?:quelqu'un|qui) (?:a-t-il|a|aurait|possede) (?:le livre )?(.+?)`],
    ['anyone have $1', String.raw`${HI.fr}(?:je cherche|cherche|chercher|trouver) (?:le livre )?(.+?)`],
    ['anyone have $1', String.raw`${HI.fr}(?:je veux|je voudrais|j'aimerais|puis-je|je peux) (?:lire|emprunter) (?:le livre )?(.+?)`],
  ],
  pt: [
    ['hi', String.raw`(?:oi|ola|bom dia|boa tarde|boa noite|e ai)(?:[\s,]+dewey)?`],
    ['yes', String.raw`sim|sim,? por favor|claro|pode|pode sim|isso|isso mesmo|quero|quero sim|beleza|certo|ta bom|por favor|adicionar|adicione|todos|sim,? todos`],
    ['no thanks', String.raw`nao,? obrigad[oa]|deixa(?: pra la)?|deixe|nada`],
    ['no', String.raw`nao`],
    ['none', String.raw`nenhum|nenhuma|pular|pule`],
    ['thanks', String.raw`obrigad[oa]|muito obrigad[oa]|valeu`],
    ['cancel', String.raw`cancelar|cancela`],
    ['undo', String.raw`desfazer|desfaz`],
    ['find', String.raw`(?:buscar|busco|procurar|procuro|quero|achar)(?: um)? livro|buscar|procurar`],
    ['lend', String.raw`emprestar(?: (?:meus |os meus )?livros)?|adicionar (?:meus |os meus )?livros|compartilhar (?:meus )?livros`],
    ['books', String.raw`(?:os |ver (?:os )?|quais )?livros(?: (?:disponiveis|tem))?|(?:o que|quais livros) (?:tem|posso pegar(?: emprestados?)?)|explorar`],
    ['more', String.raw`mais|ver mais|mais livros|proximos?`],
    ['new link', String.raw`(?:novo link|link novo)`],
    ['invite', String.raw`(?:(?:quero|como posso|como|posso) )?(?:convidar|chamar|adicionar)(?: (?:um|meus|mais|uns))? amig[oa]s?|convidar|convite|convida`],
    ['invite to $1', String.raw`(?:convidar|convite|convida) (?:para o grupo|pro grupo|para o|para|pro|pra) (.+?)`],
    ['start a group', String.raw`(?:quero )?(?:criar|cria|abrir|comecar) (?:um )?(?:novo )?(?:grupo|clube)(?: (?:de leitura|novo))?`],
    ['start a group for $1', String.raw`(?:quero )?(?:criar|cria|abrir|comecar) (?:um )?(?:novo )?(?:grupo|clube)(?: de leitura)?(?: (?:para|chamado|com o nome(?: de)?))? (.+?)`],
    ['friends', String.raw`(?:meus )?(?:amigos|grupos|amigos e grupos)`],
    ['remove $1', String.raw`(?:remover|remove|tirar|excluir) (\D.*?)`],
    ['leave $1', String.raw`(?:sair|sai) d[eo] (?:grupo )?(.+?)`],
    ['link', String.raw`(?:meu link|minha estante|estante)|entrar`],
    ['help', String.raw`ajuda|o que voce (?:faz|pode fazer)`],
    ['card', String.raw`(?:salvar (?:meu |um )?)?cartao`],
    ['deposit $1', String.raw`(?:pedir (?:uma? )?)?(?:caucao|deposito) (?:de )?(?:R?[$€]|r\$)?\s*(\d+(?:[.]\d+)?)`],
    ['deposit', String.raw`(?:pedir (?:uma? )?)?(?:caucao|deposito)`],
    ['never returned it', String.raw`.*\b(?:nao|nunca) (?:me )?(?:foi )?(?:devolveu|devolvido|devolveram|voltou)\b.*`],
    ['disconnect', String.raw`desconectar|desconecta`],
    ['whatsapp only', String.raw`(?:so|somente|apenas) (?:por |pelo |no |o )?whats ?app|whats ?app (?:so|somente|apenas)`],
    ['email only', String.raw`(?:so|somente|apenas) (?:por |pelo |no |o )?(?:e-?mail|email)|(?:e-?mail|email) (?:so|somente|apenas)`],
    ['whatsapp and email', String.raw`whats ?app e(?: por)? (?:e-?mail|email)|(?:e-?mail|email) e(?: por)? whats ?app`],
    ['stop', String.raw`parar|pare`],
    ['start', String.raw`ativar|reativar`],
    ['no $1', String.raw`(?:nao|pular|pule|sem|remover|tirar) (?:o |os )?${NUMS}`],
    ['yes $1', String.raw`(?:sim|adicionar|adicione) (?:o |os )?${NUMS}`],
    ['$1 no', String.raw`${NUMS} nao`],
    ['$1 yes', String.raw`${NUMS} sim`],
    ['$1 is $2', String.raw`(?:o )?(\d+) (?:e|seria|deveria ser) (.{2,}?)`],
    ['anyone have $1', String.raw`${HI.pt}(?:alguem|quem) (?:tem|teria) (?:o livro )?(.+?)`],
    ['anyone have $1', String.raw`${HI.pt}(?:estou procurando|procurando|procuro|procurar|buscar|busco|achar) (?:o livro )?(.+?)`],
    ['anyone have $1', String.raw`${HI.pt}(?:quero|queria|gostaria de|posso) (?:ler|pegar emprestado|pegar|pedir emprestado|pedir) (?:o livro )?(.+?)`],
  ],
  ar: [
    ['hi', String.raw`(?:مرحبا|اهلا|اهلا وسهلا|هلا|السلام عليكم|سلام|صباح الخير|مساء الخير)(?:[\s،,]+(?:ديوي|يا ديوي))?`],
    ['yes', String.raw`نعم|نعم من فضلك|اجل|ايوه|ايوا|اكيد|طبعا|تمام|حسنا|موافق|من فضلك|صحيح|اطلبه|اضف|اضفها|الكل|كلها|نعم كلها`],
    ['no thanks', String.raw`لا[،,]? شكرا|لا يهم|لا شيء`],
    ['no', String.raw`لا|كلا`],
    ['none', String.raw`لا شيء منها|ولا واحد|تخط|تخطي|تجاهل`],
    ['thanks', String.raw`شكرا|شكرا جزيلا`],
    ['cancel', String.raw`الغاء|الغ`],
    ['undo', String.raw`تراجع`],
    ['find', String.raw`بحث|البحث عن كتاب|ابحث عن كتاب|بحث عن كتاب|استعاره|استعاره كتاب`],
    ['lend', String.raw`اعاره|اعاره كتبي|اعاره كتب|اضافه كتب|مشاركه كتبي`],
    ['books', String.raw`كتب|الكتب|تصفح|ما الكتب المتاحه|الكتب المتاحه|ماذا يمكنني ان استعير|ما الذي يمكنني استعارته`],
    ['more', String.raw`المزيد|مزيد|التالي|كتب اخري`],
    ['new link', String.raw`رابط جديد`],
    ['invite', String.raw`(?:(?:اريد|كيف يمكنني|كيف|هل يمكنني) )?(?:دعوه|اضافه|ادعو|ان ادعو)(?: (?:اصدقاء|اصدقائي|صديق|الاصدقاء))|دعوه|ادع|ادعو`],
    ['invite to $1', String.raw`دعوه (?:الي مجموعه|الي|لمجموعه) (.+?)`],
    ['start a group', String.raw`(?:اريد )?(?:انشاء|انشئ|فتح|بدء) (?:مجموعه|نادي)(?: (?:جديده|قراءه|كتاب))?`],
    ['start a group for $1', String.raw`(?:اريد )?(?:انشاء|انشئ|فتح|بدء) (?:مجموعه|نادي)(?: (?:جديده|قراءه))?(?: (?:باسم|اسمها))? (.+?)`],
    ['friends', String.raw`الاصدقاء|اصدقائي|اصدقاء|المجموعات|مجموعاتي|مجموعات`],
    ['remove $1', String.raw`(?:ازاله|ازل|حذف) (\D.*?)`],
    ['leave $1', String.raw`(?:مغادره|غادر|الخروج من|خروج من) (?:مجموعه )?(.+?)`],
    ['link', String.raw`رابط|الرابط|رفي|تسجيل الدخول`],
    ['help', String.raw`مساعده|المساعده|ساعدني|ماذا يمكنك ان تفعل`],
    ['card', String.raw`(?:حفظ )?(?:ال)?بطاقه`],
    ['deposit $1', String.raw`(?:طلب )?(?:مبلغ )?تامين (?:بقيمه |قدره )?[$₪]?\s*(\d+(?:[.]\d+)?)\s*[$₪]?`],
    ['deposit', String.raw`(?:طلب )?(?:مبلغ )?(?:ال)?تامين`],
    ['never returned it', String.raw`.*(?:لم|ما) (?:يعد|يرجع|ترجع|يعده|يرجعه|تعده|ترجعه|رجع|رجعه|رجعته)(?:\s.*)?`],
    ['disconnect', String.raw`فصل|افصل|قطع الاتصال`],
    ['whatsapp only', String.raw`(?:واتس ?اب|واتساب|whats ?app) فقط|فقط (?:واتس ?اب|واتساب|whats ?app)`],
    ['email only', String.raw`(?:(?:ال)?بريد(?: (?:ال)?الكتروني)?|(?:ال)?ايميل) فقط|فقط (?:(?:ال)?بريد(?: (?:ال)?الكتروني)?|(?:ال)?ايميل)`],
    ['whatsapp and email', String.raw`(?:واتس ?اب|واتساب|whats ?app) و ?(?:(?:ال)?بريد(?: (?:ال)?الكتروني)?|(?:ال)?ايميل)|(?:(?:ال)?بريد(?: (?:ال)?الكتروني)?|(?:ال)?ايميل) و ?(?:واتس ?اب|واتساب|whats ?app)`],
    ['stop', String.raw`توقف|ايقاف|اوقف|قف`],
    ['start', String.raw`ابدا|تشغيل`],
    ['no $1', String.raw`(?:لا|تخط|بدون|احذف) ${NUMS}`],
    ['yes $1', String.raw`(?:نعم|اضف) ${NUMS}`],
    ['$1 no', String.raw`${NUMS} لا`],
    ['$1 yes', String.raw`${NUMS} نعم`],
    ['$1 is $2', String.raw`(\d+) (?:هو|هي) (.{2,}?)`],
    ['anyone have $1', String.raw`${HI.ar}(?:هل )?(?:لدي احدكم|لدي احد|عند احد|احد عنده|احد لديه|يوجد لدي احد) (?:كتاب )?(.+?)`],
    ['anyone have $1', String.raw`${HI.ar}(?:من|مين|لدي من) (?:لديه|عنده|يملك) (?:كتاب )?(.+?)`],
    ['anyone have $1', String.raw`${HI.ar}(?:انا )?(?:ابحث عن|بحث عن|ادور علي|بحث) (?:كتاب )?(.+?)`],
    ['anyone have $1', String.raw`${HI.ar}(?:اريد|اود|هل يمكنني|ممكن) (?:ان )?(?:اقرا|قراءه|استعير|استعاره) (?:كتاب )?(.+?)`],
  ],
  hi: [
    ['hi', String.raw`(?:नमस्ते|नमस्कार|हाय|हैलो|हेलो)(?:[\s,]+ड्यूई)?`],
    ['yes', String.raw`(?:जी )?हां(?: जी)?|हा|जी|ठीक है|ठीक|बिल्कुल|ज़रूर|जरूर|सही|सही है|मांग लो|मांग लें|जोड़ें|जोड़ दो|जोड़ दें|सब|सभी|हां सब`],
    ['no thanks', String.raw`(?:नहीं|नही),? (?:धन्यवाद|शुक्रिया)|रहने दो|रहने दें|कुछ नहीं`],
    ['no', String.raw`(?:जी )?(?:नहीं|नही|ना)`],
    ['none', String.raw`कोई नहीं|छोड़ दो|छोड़ दें`],
    ['thanks', String.raw`धन्यवाद|शुक्रिया`],
    ['cancel', String.raw`रद्द(?: करें| करो)?`],
    ['undo', String.raw`वापस(?: लें| लो)?`],
    ['find', String.raw`खोजें|खोजो|ढूंढें|किताब (?:खोजें|ढूंढें|चाहिए|खोजनी है)`],
    ['lend', String.raw`(?:(?:अपनी |मेरी )?किताबें )?उधार (?:दें|देना|देनी हैं|दो)|(?:अपनी )?किताबें जोड़ें`],
    ['books', String.raw`किताबें|(?:कौन सी )?किताबें (?:दिखाओ|दिखाएं|हैं)|क्या (?:उधार )?ले सकते हैं|मैं क्या (?:उधार )?ले सकता हूं|मैं क्या (?:उधार )?ले सकती हूं`],
    ['more', String.raw`और|और दिखाएं|और दिखाओ|और किताबें|अगला|अगली`],
    ['new link', String.raw`नया लिंक`],
    ['invite', String.raw`(?:दोस्तों को |दोस्त )?(?:बुलाएं|बुलाओ|बुलाना है|जोड़ें)|(?:बुलाएं|बुलाओ) (?:दोस्त|दोस्तों को)|आमंत्रित करें`],
    ['invite to $1', String.raw`(?:बुलाएं|बुलाओ) (.+?)`],
    ['invite to $1', String.raw`(.+?) में (?:बुलाएं|बुलाओ)`],
    ['start a group', String.raw`(?:नया |एक )?(?:समूह|ग्रुप) (?:बनाएं|बनाओ|बनाना है)`],
    ['start a group for $1', String.raw`(?:नया |एक )?(?:समूह|ग्रुप) (?:बनाएं|बनाओ) (.+?)`],
    ['friends', String.raw`(?:मेरे )?(?:दोस्त|समूह|ग्रुप)`],
    ['no $1', String.raw`(?:नहीं|नही|हटाएं|छोड़ें) ${NUMS}`],
    ['remove $1', String.raw`(?:हटाएं|हटाओ) (\D.*?)`],
    ['remove $1', String.raw`(\D.*?) को (?:हटाएं|हटाओ)`],
    ['leave $1', String.raw`(?:छोड़ें|छोड़ो) (?:समूह )?(.+?)`],
    ['link', String.raw`लिंक|मेरी शेल्फ़|मेरी शेल्फ|शेल्फ़`],
    ['help', String.raw`मदद|सहायता|आप क्या कर सकते हैं`],
    ['card', String.raw`कार्ड(?: सेव करें)?`],
    ['deposit $1', String.raw`(?:जमानत|ज़मानत) [$₹]?\s*(\d+(?:[.]\d+)?)|[$₹]?\s*(\d+(?:[.]\d+)?) (?:की )?(?:जमानत|ज़मानत)`],
    ['deposit', String.raw`(?:जमानत|ज़मानत)(?: मांगें)?`],
    ['never returned it', String.raw`.*(?:नहीं|नही) (?:लौटाई|लौटाया|लौटी|लौटायी|मिली|आई)(?:\s.*)?`],
    ['disconnect', String.raw`डिस्कनेक्ट(?: करें)?|अलग करें`],
    ['whatsapp only', String.raw`(?:सिर्फ़|सिर्फ|केवल|बस) (?:व्हाट्सएप|व्हाट्सऐप|whats ?app)(?: पर)?|(?:व्हाट्सएप|व्हाट्सऐप|whats ?app) (?:ही|पर ही)`],
    ['email only', String.raw`(?:सिर्फ़|सिर्फ|केवल|बस) (?:ईमेल|email)(?: पर)?|(?:ईमेल|email) (?:ही|पर ही)`],
    ['whatsapp and email', String.raw`(?:व्हाट्सएप|व्हाट्सऐप|whats ?app) और (?:ईमेल|email)|(?:ईमेल|email) और (?:व्हाट्सएप|व्हाट्सऐप|whats ?app)`],
    ['stop', String.raw`बंद करें|बंद करो|रुकें|रोकें`],
    ['start', String.raw`चालू करें|चालू करो`],
    ['yes $1', String.raw`(?:हां|जोड़ें) ${NUMS}`],
    ['$1 no', String.raw`${NUMS} (?:नहीं|नही)`],
    ['$1 yes', String.raw`${NUMS} (?:हां|सही)`],
    ['$1 is $2', String.raw`(\d+)(?:,| तो)? (.{2,}?) है`],
    ['anyone have $1', String.raw`${HI.hi}(?:किसी|किस) के पास (.+?) (?:है|होगी|होगा)`],
    ['anyone have $1', String.raw`${HI.hi}किसके पास (.+?) (?:है|होगी|होगा)`],
    ['anyone have $1', String.raw`${HI.hi}(.+?) (?:किसके|किसी के) पास (?:है|होगी|होगा)`],
    ['anyone have $1', String.raw`${HI.hi}(?:मुझे |मैं )?(.+?) (?:चाहिए|पढ़नी है|पढ़ना है|ढूंढ रहा हूं|ढूंढ रही हूं|खोज रहा हूं|खोज रही हूं)`],
    ['anyone have $1', String.raw`${HI.hi}(?:खोजें|खोजो|ढूंढें) (.+?)`],
  ],
  zh: [
    ['hi', String.raw`(?:你好|您好|嗨|哈喽|哈啰|早上好|晚上好)[\s,，]*(?:dewey|呀|啊)?`],
    ['yes', String.raw`是|是的|好|好的|好啊|可以|行|对|对的|要|要的|嗯|没错|当然|请帮我借|借吧|添加|都是|全部|全部添加|都加`],
    ['no thanks', String.raw`不用|不用了|不了|不要|不需要|不用谢谢|不了谢谢|算了|没事|没什么`],
    ['no', String.raw`不|不是|不对|否|没有`],
    ['none', String.raw`都不是|都不要|跳过|全部跳过`],
    ['thanks', String.raw`谢谢|多谢|谢谢你`],
    ['cancel', String.raw`取消`],
    ['undo', String.raw`撤销|撤回`],
    ['find', String.raw`找书|找一本书|找本书|借书|我想借书|搜索|查找`],
    ['lend', String.raw`借出|借出我的书|借出书|分享我的书|添加书|加书`],
    ['books', String.raw`书|书籍|浏览|看看书|有什么书|有哪些书|可以借什么|能借什么|我能借什么|我可以借什么`],
    ['more', String.raw`更多|还有吗|下一页|继续`],
    ['new link', String.raw`新链接|换链接`],
    ['invite', String.raw`(?:我想|怎么|如何)?(?:邀请|添加|加)(?:我的)?(?:朋友|好友)|邀请`],
    ['invite to $1', String.raw`邀请(?:加入|到|进)\s*(.+?)`],
    ['start a group', String.raw`(?:我想)?(?:建群|(?:创建|新建|建|开)(?:一个|个)?(?:群组|群|小组|读书会))`],
    ['start a group for $1', String.raw`(?:我想)?(?:建群|(?:创建|新建|建|开)(?:一个|个)?(?:群组|群|小组|读书会))(?:叫|名叫|名为)?[\s:：]*(.+?)`],
    ['friends', String.raw`(?:我的)?(?:朋友|好友|群组|朋友和群组)`],
    ['no $1', String.raw`(?:不要|不|跳过|移除)\s*${NUMS}`],
    ['remove $1', String.raw`(?:移除|删除)\s*(\D.*?)`],
    ['leave $1', String.raw`(?:退出|离开)(?:群组)?\s*(.+?)`],
    ['link', String.raw`链接|我的书架|书架|登录`],
    ['help', String.raw`帮助|菜单|你能做什么|你会什么`],
    ['card', String.raw`(?:绑定)?(?:银行)?卡`],
    ['deposit $1', String.raw`(?:要求|要)?押金\s*[$¥￥]?\s*(\d+(?:[.]\d+)?)\s*(?:元|美元)?`],
    ['deposit', String.raw`(?:要求|要|收)?押金`],
    ['never returned it', String.raw`.*(?:没有?|一直没有?|从来没有?|未)(?:归还|还|还给我|还回来).*`],
    ['disconnect', String.raw`断开|断开连接`],
    ['whatsapp only', String.raw`(?:只要|仅|只用|只)\s*whats ?app`],
    ['email only', String.raw`(?:只要|仅|只用|只)\s*(?:电子邮件|邮件|邮箱|email)`],
    ['whatsapp and email', String.raw`whats ?app\s*(?:和|与|跟|、)\s*(?:电子邮件|邮件|邮箱|email)|(?:电子邮件|邮件|邮箱|email)\s*(?:和|与|跟|、)\s*whats ?app`],
    ['stop', String.raw`停止|停|关闭提醒`],
    ['start', String.raw`开启|开启提醒`],
    ['yes $1', String.raw`(?:是|要|添加)\s*${NUMS}`],
    ['$1 no', String.raw`${NUMS}\s*(?:不要|不是|不对|不)`],
    ['$1 yes', String.raw`${NUMS}\s*(?:是的|是|对|要)`],
    ['$1 is $2', String.raw`第?(\d+)(?:本|号)?\s*(?:应该是|是)\s*(.{1,}?)`],
    ['anyone have $1', String.raw`${HI.zh}(?:谁有|有没有人有|有人有|哪位有|谁那里有)\s*(.+?)(?:这本书|的书)?\s*(?:吗|么|呢)?`],
    ['anyone have $1', String.raw`${HI.zh}(?:我)?(?:想借|想读|想看|想找|在找|要找|能借|可以借)(?:一下|一本)?\s*(.+?)(?:这本书)?\s*(?:吗|么)?`],
    ['anyone have $1', String.raw`${HI.zh}(?:找书|找|搜索|查找)\s*(.+?)`],
  ],
};

const END = String.raw`[\s.!?。！？؟।…👍🙏]*`;
const RULES = Object.entries(WORDS).flatMap(([lang, rows]) => rows.map(([meaning, said]) => ({
  lang, meaning, re: new RegExp(String.raw`^[\s¡¿]*(?:${said})${END}$`.normalize('NFC'), 'du'),
})));

// Written the same in English, so they only count in a chat already in that language.
const ENGLISH = /^(?:invite|remove|stop|menu)\b/;

const unquote = (s) => s.trim().replace(/^["“'‘«《「\s]+|["”'’»》」\s]+$/g, '').trim();

// "by" where these languages say it plainly. A bare "de" may belong to the title, so
// find.js only tries that one when the whole title isn't found.
const BY = /^(.+?)[»”"》]?\s*(?:\s(?:escrito por|por|écrit par|par|para el autor|تأليف|للكاتب|للكاتبة|लेखक)\s|作者[:：是]?\s*|[,，]\s*作者\s*)(.+)$/u;

// { text: the English for it, lang: the language it was in }, or null when it isn't one of
// these. `current` is the language of the conversation, for words two languages share.
export function toEnglish(text, current = null) {
  const original = String(text || '').normalize('NFC').replace(/[\u064B-\u0652\u200e\u200f]/g, '').replace(DIGITS, ascii).trim();
  if (!original || original.length > 300) return null;
  const folded = fold(original);
  if (/^#?\d+$/.test(folded)) return original === String(text).trim() ? null : { text: original, lang: null };
  const hits = RULES.filter((r) => r.re.test(folded));
  if (!hits.length) return null;
  const rule = hits.find((r) => r.lang === current) || (ENGLISH.test(folded) ? null : hits[0]);
  if (!rule) return null;
  const { indices } = rule.re.exec(folded);
  const groups = indices.slice(1).filter(Boolean).map(([a, z]) => unquote(original.slice(a, z)));
  if (/\$/.test(rule.meaning) && groups.some((g) => !g)) return null;
  let out = rule.meaning.replace(/\$(\d)/g, (_, n) => groups[n - 1]);
  if (/^anyone/.test(out)) out = out.replace(BY, (_, title, author) => `${unquote(title)} by ${author}`);
  // "1 y 3" -> "1, 3"
  if (/^(?:yes|no) |(?: yes| no)$/.test(out)) out = out.replace(/(\d)\s*(?:、|，|y|et|e|و|और|和)\s*(?=\d)/g, '$1, ');
  return { text: out, lang: rule.lang };
}
