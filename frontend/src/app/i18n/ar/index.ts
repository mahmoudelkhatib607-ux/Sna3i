import type { Dict } from '../../core/i18n/i18n';
import common from './common';
import shell from './shell';
import feed from './feed';
import messages from './messages';
import search from './search';
import pro from './pro';
import api from './api';
import auth from './auth';

/** Dictionnaire complet (chargé à la demande quand cette langue est choisie). */
const dict: Dict = { ...api, ...auth, ...feed, ...messages, ...search, ...pro, ...shell, ...common };
export default dict;
