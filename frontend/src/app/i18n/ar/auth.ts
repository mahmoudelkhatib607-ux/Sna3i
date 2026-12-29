import type { Dict } from '../../core/i18n/i18n';

// Clé = texte français exact utilisé dans le code ; valeur = traduction.
// Inscription, mot de passe oublié / réinitialisation, boîtes de dialogue partagées, petits composants partagés.
export default {
  // ---------- Inscription ----------
  'C’est rapide et facile.': 'إنه سريع وسهل.',
  'Nom complet': 'الاسم الكامل',
  'Téléphone (optionnel)': 'الهاتف (اختياري)',
  'Nouveau mot de passe (6 caractères min.)': 'كلمة مرور جديدة (6 أحرف على الأقل)',
  'Choisir votre ville': 'اختر مدينتك',
  'Je suis': 'أنا',
  'En cliquant sur S’inscrire, vous acceptez que vos informations de profil soient visibles par les autres membres de YedPro.':
    'بالنقر على «تسجيل»، فإنك توافق على أن تكون معلومات ملفك الشخصي مرئية لأعضاء YedPro الآخرين.',
  'Création…': 'جارٍ إنشاء الحساب…',
  'S’inscrire': 'تسجيل',
  'Vous avez déjà un compte ?': 'هل لديك حساب بالفعل؟',
  'Choisissez au moins un rôle.': 'اختر صفة واحدة على الأقل.',
  'Échec de l’inscription.': 'تعذّر التسجيل.',

  // ---------- Mot de passe oublié ----------
  'Mot de passe oublié': 'نسيت كلمة المرور',
  'Saisissez l’adresse e-mail de votre compte. Nous vous enverrons un lien pour choisir un nouveau mot de passe.':
    'أدخل البريد الإلكتروني المرتبط بحسابك، وسنرسل إليك رابطًا لاختيار كلمة مرور جديدة.',
  'Vérifiez votre boîte de réception.': 'تحقّق من بريدك الوارد.',
  'Si un compte YedPro est associé à <strong>{email}</strong>, vous allez recevoir un e-mail avec un lien de réinitialisation. Ce lien est valable 2 heures.':
    'إذا كان هناك حساب YedPro مرتبط بـ <strong>{email}</strong>، فستصلك رسالة بريد إلكتروني تتضمّن رابطًا لإعادة تعيين كلمة المرور. هذا الرابط صالح لمدة ساعتين.',
  'Pensez à regarder dans les courriers indésirables.': 'لا تنسَ التحقّق من مجلد الرسائل غير المرغوب فيها.',
  'Retour à la connexion': 'العودة إلى تسجيل الدخول',
  'Envoyer le lien': 'إرسال الرابط',
  'Renvoyer': 'إعادة الإرسال',
  'Saisissez une adresse e-mail valide.': 'أدخل بريدًا إلكترونيًا صالحًا.',
  'Le service est momentanément indisponible. Réessayez.': 'الخدمة غير متاحة مؤقتًا. أعد المحاولة.',

  // ---------- Nouveau mot de passe ----------
  'Mot de passe modifié': 'تم تغيير كلمة المرور',
  'Choisissez un nouveau mot de passe': 'اختر كلمة مرور جديدة',
  'Ce lien de réinitialisation est incomplet. Ouvrez à nouveau le lien reçu par e-mail ou refaites une demande.':
    'رابط إعادة التعيين هذا غير مكتمل. افتح مجددًا الرابط الذي وصلك عبر البريد الإلكتروني أو قدّم طلبًا جديدًا.',
  'Compte : <strong>{email}</strong>': 'الحساب: <strong>{email}</strong>',
  'Nouveau mot de passe': 'كلمة المرور الجديدة',
  'Afficher': 'إظهار',
  'Confirmez le mot de passe': 'أكّد كلمة المرور',
  '6 caractères minimum, avec au moins un chiffre, une minuscule et une majuscule.':
    '6 أحرف على الأقل، تتضمّن رقمًا واحدًا على الأقل وحرفًا لاتينيًا صغيرًا وآخر كبيرًا.',
  'Votre mot de passe a été modifié. Vous pouvez maintenant vous connecter.': 'تم تغيير كلمة المرور. يمكنك الآن تسجيل الدخول.',
  'Nouvelle demande': 'طلب جديد',
  'Les deux mots de passe ne correspondent pas.': 'كلمتا المرور غير متطابقتين.',
  'La réinitialisation a échoué. Réessayez.': 'تعذّرت إعادة تعيين كلمة المرور. أعد المحاولة.',

  // ---------- Signalement ----------
  'Merci': 'شكرًا',
  'Pourquoi signalez-vous ce profil ?': 'لماذا تُبلغ عن هذا الملف الشخصي؟',
  'Pourquoi signalez-vous ce commentaire ?': 'لماذا تُبلغ عن هذا التعليق؟',
  'Pourquoi signalez-vous cette publication ?': 'لماذا تُبلغ عن هذا المنشور؟',
  'Votre signalement est anonyme. L’équipe YedPro l’examinera.': 'بلاغك مجهول الهوية، وسيراجعه فريق YedPro.',
  'Précisions (facultatif)': 'تفاصيل إضافية (اختياري)',
  'Votre signalement a bien été envoyé.': 'تم إرسال بلاغك بنجاح.',
  'Nous vous remercions de contribuer à la sécurité de YedPro.': 'شكرًا لمساهمتك في الحفاظ على أمان YedPro.',
  'Vous ne verrez plus ses publications et vous ne pourrez plus vous écrire ni vous appeler.':
    'لن ترى منشورات هذا الشخص بعد الآن، ولن يعود بإمكانكما التراسل أو الاتصال ببعضكما.',
  'Impossible d’envoyer le signalement. Réessayez.': 'تعذّر إرسال البلاغ. أعد المحاولة.',
  // Motifs de signalement : envoyés en français à l'API, affichés traduits ici et dans l'administration.
  'Spam ou arnaque': 'رسائل مزعجة أو احتيال',
  'Contenu inapproprié': 'محتوى غير لائق',
  'Fausse information': 'معلومات خاطئة',
  'Harcèlement ou propos haineux': 'مضايقة أو خطاب كراهية',
  'Ce n’est pas une vraie réalisation': 'ليس إنجازًا حقيقيًا',
  'Autre': 'سبب آخر',
  'Faux profil ou usurpation d’identité': 'ملف شخصي مزيّف أو انتحال هوية',
  'Arnaque': 'احتيال',
  'Harcèlement': 'مضايقة',
  'Comportement inapproprié': 'سلوك غير لائق',
  'Spam': 'رسائل مزعجة',

  // ---------- Blocage ----------
  'Bloquer {name} ?': 'حظر {name}؟',
  '{name} ne pourra plus :': 'لن يعود بإمكان {name}:',
  'vous envoyer de messages ni vous appeler ;': 'مراسلتك أو الاتصال بك؛',
  'voir vos publications, vos stories ni votre profil ;': 'رؤية منشوراتك أو قصصك أو ملفك الشخصي؛',
  'vous mentionner ni commenter vos publications.': 'الإشارة إليك أو التعليق على منشوراتك.',
  'Vous ne verrez plus son contenu non plus. Les abonnements entre vous sont supprimés. {name} ne sera pas prévenu(e). Vous pourrez débloquer à tout moment depuis « Personnes bloquées ».':
    'ولن ترى أنت أيضًا محتوى هذا الشخص، وستُلغى المتابعات بينكما. لن يتم إعلام {name}. يمكنك إلغاء الحظر في أي وقت من «الأشخاص المحظورون».',
  '{name} est bloqué(e).': 'تم حظر {name}.',
  'Le blocage a échoué. Réessayez.': 'تعذّر الحظر. أعد المحاولة.',

  // ---------- Partage ----------
  'Fil d’actualité': 'آخر الأخبار',
  'Dites quelque chose à propos de cette publication…': 'قل شيئًا عن هذا المنشور…',
  'Partager maintenant': 'مشاركة الآن',
  'Envoyer en message': 'إرسال في رسالة',
  'Rechercher une conversation': 'البحث عن محادثة',
  'Envoyé': 'تم الإرسال',
  'Aucune conversation trouvée.': 'لم يتم العثور على أي محادثة.',
  'Aucune conversation pour le moment.': 'لا توجد محادثات حاليًا.',
  'Publication partagée sur votre fil.': 'تمت مشاركة المنشور في آخر الأخبار.',
  'Le partage a échoué.': 'تعذّرت المشاركة.'
} satisfies Dict;
