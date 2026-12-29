import type { Dict } from '../../core/i18n/i18n';

// Clé = texte français exact utilisé dans le code ; valeur = traduction.
// Inscription, mot de passe oublié / réinitialisation, boîtes de dialogue partagées, petits composants partagés.
export default {
  // ---------- Inscription ----------
  'C’est rapide et facile.': 'فيسع وساهل.',
  'Nom complet': 'الاسم واللقب',
  'Téléphone (optionnel)': 'نومرو التليفون (موش ضروري)',
  'Nouveau mot de passe (6 caractères min.)': 'كلمة سر جديدة (6 حروف على الأقل)',
  'Choisir votre ville': 'اختار مدينتك',
  'Je suis': 'آنا',
  'En cliquant sur S’inscrire, vous acceptez que vos informations de profil soient visibles par les autres membres de YedPro.':
    'كي تنزل على «تسجّل»، راك موافق اللي المعلومات متاع البروفيل متاعك تكون ظاهرة لبقية الأعضاء في YedPro.',
  'Création…': 'قاعد يتعمل الكونت…',
  'S’inscrire': 'تسجّل',
  'Vous avez déjà un compte ?': 'عندك كونت من قبل؟',
  'Choisissez au moins un rôle.': 'اختار على الأقل صفة وحدة (حريف ولا صنايعي).',
  'Échec de l’inscription.': 'التسجيل ما نجحش.',

  // ---------- Mot de passe oublié ----------
  'Mot de passe oublié': 'نسيت كلمة السر',
  'Saisissez l’adresse e-mail de votre compte. Nous vous enverrons un lien pour choisir un nouveau mot de passe.':
    'اكتب الإيميل متاع الكونت متاعك، ونبعثولك رابط باش تختار بيه كلمة سر جديدة.',
  'Vérifiez votre boîte de réception.': 'شوف الإيميلات اللي وصلتك.',
  'Si un compte YedPro est associé à <strong>{email}</strong>, vous allez recevoir un e-mail avec un lien de réinitialisation. Ce lien est valable 2 heures.':
    'كان فمّا كونت YedPro مربوط بـ <strong>{email}</strong>، باش يوصلك إيميل فيه رابط باش تبدّل كلمة السر. الرابط هذا صالح ساعتين.',
  'Pensez à regarder dans les courriers indésirables.': 'ما تنساش تشوف زادة في السبام.',
  'Retour à la connexion': 'ارجع للدخول',
  'Envoyer le lien': 'ابعث الرابط',
  'Renvoyer': 'عاود ابعث',
  'Saisissez une adresse e-mail valide.': 'اكتب إيميل صحيح.',
  'Le service est momentanément indisponible. Réessayez.': 'الخدمة موش متوفّرة توّا. عاود جرّب.',

  // ---------- Nouveau mot de passe ----------
  'Mot de passe modifié': 'كلمة السر تبدّلت',
  'Choisissez un nouveau mot de passe': 'اختار كلمة سر جديدة',
  'Ce lien de réinitialisation est incomplet. Ouvrez à nouveau le lien reçu par e-mail ou refaites une demande.':
    'الرابط هذا موش كامل. حلّ من جديد الرابط اللي جاك في الإيميل ولا اعمل طلب جديد.',
  'Compte : <strong>{email}</strong>': 'الكونت: <strong>{email}</strong>',
  'Nouveau mot de passe': 'كلمة السر الجديدة',
  'Afficher': 'ورّي',
  'Confirmez le mot de passe': 'أكّد كلمة السر',
  '6 caractères minimum, avec au moins un chiffre, une minuscule et une majuscule.':
    '6 حروف على الأقل، فيهم رقم وحرف صغير وحرف كبير (بالحروف اللاتينية).',
  'Votre mot de passe a été modifié. Vous pouvez maintenant vous connecter.': 'كلمة السر متاعك تبدّلت. توّا تنجم تدخل.',
  'Nouvelle demande': 'طلب جديد',
  'Les deux mots de passe ne correspondent pas.': 'كلمتين السر موش كيف كيف.',
  'La réinitialisation a échoué. Réessayez.': 'ما نجمناش نبدّلو كلمة السر. عاود جرّب.',

  // ---------- Signalement ----------
  'Merci': 'يعيشك',
  'Pourquoi signalez-vous ce profil ?': 'علاش تبلّغ على البروفيل هذا؟',
  'Pourquoi signalez-vous ce commentaire ?': 'علاش تبلّغ على التعليق هذا؟',
  'Pourquoi signalez-vous cette publication ?': 'علاش تبلّغ على البوست هذا؟',
  'Votre signalement est anonyme. L’équipe YedPro l’examinera.': 'البلاغ متاعك بلا اسم، وفريق YedPro باش يثبّت فيه.',
  'Précisions (facultatif)': 'تفاصيل زايدة (كان تحب)',
  'Votre signalement a bien été envoyé.': 'البلاغ متاعك وصل.',
  'Nous vous remercions de contribuer à la sécurité de YedPro.': 'يعيشك على مساهمتك في أمان YedPro.',
  'Vous ne verrez plus ses publications et vous ne pourrez plus vous écrire ni vous appeler.':
    'ما عادش تشوف البوستات متاعو، وما عادش تنجمو تبعثو لبعضكم ولا تكلّمو بعضكم.',
  'Impossible d’envoyer le signalement. Réessayez.': 'ما نجمناش نبعثو البلاغ. عاود جرّب.',
  // Motifs de signalement : envoyés en français à l'API, affichés traduits ici et dans l'administration.
  'Spam ou arnaque': 'سبام ولا تحيّل',
  'Contenu inapproprié': 'محتوى موش لايق',
  'Fausse information': 'معلومة غالطة',
  'Harcèlement ou propos haineux': 'مضايقة ولا كلام فيه كراهية',
  'Ce n’est pas une vraie réalisation': 'موش خدمة حقيقية',
  'Autre': 'حاجة أخرى',
  'Faux profil ou usurpation d’identité': 'بروفيل مزيّف ولا عامل روحو شخص آخر',
  'Arnaque': 'تحيّل',
  'Harcèlement': 'مضايقة',
  'Comportement inapproprié': 'تصرّف موش لايق',
  'Spam': 'سبام',

  // ---------- Blocage ----------
  'Bloquer {name} ?': 'تحب تعمل بلوك لـ{name}؟',
  '{name} ne pourra plus :': '{name} ما عادش ينجم:',
  'vous envoyer de messages ni vous appeler ;': 'يبعثلك ميساجات ولا يكلّمك؛',
  'voir vos publications, vos stories ni votre profil ;': 'يشوف البوستات والستوريات والبروفيل متاعك؛',
  'vous mentionner ni commenter vos publications.': 'يعملك منشن ولا يعلّق على البوستات متاعك.',
  'Vous ne verrez plus son contenu non plus. Les abonnements entre vous sont supprimés. {name} ne sera pas prévenu(e). Vous pourrez débloquer à tout moment depuis « Personnes bloquées ».':
    'وإنتِ زادة ما عادش تشوف المحتوى متاعو، والمتابعة اللي بيناتكم تتنحّى. ما باش يوصل حتى إشعار لـ{name}. تنجم تنحّي البلوك وقتلي تحب من «الناس اللي عملتلهم بلوك».',
  '{name} est bloqué(e).': 'عملت بلوك لـ{name}.',
  'Le blocage a échoué. Réessayez.': 'البلوك ما تعملش. عاود جرّب.',

  // ---------- Partage ----------
  'Fil d’actualité': 'آخر الأخبار',
  'Dites quelque chose à propos de cette publication…': 'قول حاجة على البوست هذا…',
  'Partager maintenant': 'شارك توّا',
  'Envoyer en message': 'ابعثو في ميساج',
  'Rechercher une conversation': 'لوّج على دردشة',
  'Envoyé': 'تبعث',
  'Aucune conversation trouvée.': 'ما لقينا حتى دردشة.',
  'Aucune conversation pour le moment.': 'ما فمّا حتى دردشة توّا.',
  'Publication partagée sur votre fil.': 'البوست تشارك في آخر الأخبار.',
  'Le partage a échoué.': 'المشاركة ما نجحتش.'
} satisfies Dict;
