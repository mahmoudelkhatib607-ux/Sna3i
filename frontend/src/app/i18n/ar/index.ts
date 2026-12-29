import type { Dict } from '../../core/i18n/i18n';
import common from './common';
import shell from './shell';
import feed from './feed';
import messages from './messages';
import search from './search';
import pro from './pro';
import api from './api';
import places from './places';
import auth from './auth';
import errors from './errors';

/** Dictionnaire complet (chargé à la demande quand cette langue est choisie). */
const dict: Dict = { ...places, ...api, ...auth, ...errors, ...feed, ...messages, ...search, ...pro, ...shell, ...common };
export default dict;
