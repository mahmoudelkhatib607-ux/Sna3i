import type { Dict } from '../../core/i18n/i18n';
import common from './common';
import shell from './shell';
import feed from './feed';
import messages from './messages';
import search from './search';
import marketplace from './marketplace';
import admin from './admin';
import backoffice from './backoffice';
import pro from './pro';
import api from './api';
import places from './places';
import auth from './auth';
import errors from './errors';
import security from './security';
import publicPages from './public';

/** Dictionnaire complet (chargé à la demande quand cette langue est choisie). */
const dict: Dict = { ...places, ...api, ...auth, ...errors, ...security, ...publicPages, ...feed, ...messages, ...search, ...marketplace, ...admin, ...backoffice, ...pro, ...shell, ...common };
export default dict;
