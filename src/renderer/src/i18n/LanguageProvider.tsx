import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from 'react'

export type AppLanguage = 'fr' | 'en'

const STORAGE_KEY = 'dentia-ui-language'

const english: Record<string, string> = {
  'Vue d’ensemble': 'Overview',
  'Calendrier': 'Calendar',
  'Patients': 'Patients',
  'Paiements': 'Payments',
  'Inventaire & Équipements': 'Inventory & Equipment',
  'Archives': 'Archives',
  'Journal d’activité': 'Activity log',
  'Paramètres': 'Settings',
  'Nouvel article': 'New item',
  'Valeur totale du stock': 'Total stock value',
  'Articles référencés': 'Referenced items',
  'Stock faible (Alerte)': 'Low stock (Alert)',
  'Ruptures de stock': 'Out of stock',
  'Articles en stock': 'In-stock items',
  'Désignation & Catégorie': 'Item & Category',
  'État du stock': 'Stock status',
  'Prix d\'achat': 'Purchase price',
  'Valeur totale': 'Total value',
  'Emplacement / Fournisseur': 'Location / Supplier',
  'Actions rapides': 'Quick actions',
  'En stock': 'In stock',
  'Stock faible': 'Low stock',
  'Rupture de stock': 'Out of stock',
  'Ajuster le stock': 'Adjust stock',
  'Espace de travail': 'Workspace',
  'Cabinet actuel': 'Current clinic',
  'Données locales chiffrées': 'Encrypted local data',
  'Modifier mes informations': 'Edit my information',
  'Verrouiller': 'Lock',
  'Chef docteur': 'Chief doctor',
  'Docteur': 'Doctor',
  'Assistant(e)': 'Assistant',
  'Aujourd’hui': 'Today',
  'Jour': 'Day',
  'Semaine': 'Week',
  'Mois': 'Month',
  'Annuler': 'Cancel',
  'Enregistrer': 'Save',
  'Modifier': 'Edit',
  'Supprimer': 'Delete',
  'Fermer': 'Close',
  'Changer': 'Change',
  'Retirer': 'Remove',
  'Restaurer': 'Restore',
  'Rechercher': 'Search',
  'Retour': 'Back',
  'Effacer': 'Clear',
  'Effacer la recherche': 'Clear search',
  'Effacer la date': 'Clear date',
  'Filtrer par date de paiement': 'Filter by payment date',
  'Afficher uniquement les paiements de cette date': 'Show only payments from this date',
  'Suivi financier': 'Financial tracking',
  'Historique des encaissements et situation financière par docteur.': 'Payment history and financial position by doctor.',
  'Historique non modifiable': 'Read-only history',
  'Total payé': 'Total paid',
  'Reste à payer': 'Remaining',
  'Total estimé': 'Estimated total',
  'Patient, reçu, traitement ou utilisateur…': 'Patient, receipt, treatment or user…',
  'Filtrer par docteur': 'Filter by doctor',
  'Tous les docteurs': 'All doctors',
  'Historique des paiements': 'Payment history',
  'Les encaissements enregistrés sont conservés en lecture seule.': 'Recorded cash payments are retained as read-only entries.',
  'Date / reçu': 'Date / receipt',
  'Patient': 'Patient',
  'Traitement': 'Treatment',
  'Encaissé par': 'Collected by',
  'Montant': 'Amount',
  'À solder': 'Outstanding',
  'Non affecté': 'Unallocated',
  'Ancienne annulation': 'Previous cancellation',
  'Aucun paiement correspondant': 'No matching payment',
  'Aucun paiement enregistré': 'No payment recorded',
  'Modifiez votre recherche pour afficher d’autres encaissements.': 'Change the search to display other payments.',
  'Les paiements apparaîtront ici après leur enregistrement dans un dossier patient.': 'Payments will appear here after they are recorded in a patient file.',
  'Filtrer les paiements avec cet identifiant patient': 'Filter payments using this patient ID',
  'Rendez-vous': 'Appointments',
  'Planifiez et suivez chaque passage au cabinet.': 'Schedule and track every clinic visit.',
  'Planifiez et suivez chaque passage au cabinet': 'Schedule and track every clinic visit',
  'Filtrer le calendrier par docteur': 'Filter calendar by doctor',
  'Vue du calendrier': 'Calendar view',
  'Période précédente': 'Previous period',
  'Période suivante': 'Next period',
  'Cliquer dans un créneau libre pour ajouter un rendez-vous': 'Click an empty time slot to add an appointment',
  'Cliquer dans un espace libre pour ajouter un rendez-vous': 'Click an empty area to add an appointment',
  'Double-cliquer pour ouvrir la journée': 'Double-click to open the day',
  'Double-cliquer dans le mois pour ouvrir sa première semaine': 'Double-click the month to open its first week',
  'Planning du jour': 'Today’s schedule',
  'Planning de la journée': 'Today’s schedule',
  'Résumé du jour': 'Today’s summary',
  'Rendez-vous aujourd’hui': 'Appointments today',
  'Rendez-vous confirmés': 'Confirmed appointments',
  'Confirmés pour aujourd’hui': 'Confirmed today',
  'Fin du dernier traitement': 'Last treatment end time',
  'Selon le planning actuel': 'Based on the current schedule',
  'Suivez le planning et les points importants du cabinet.': 'Track the schedule and the clinic’s important information.',
  'Bonjour, voici votre journée.': 'Good morning, here is your day.',
  'Bon après-midi, voici votre journée.': 'Good afternoon, here is your day.',
  'Nouveau rendez-vous': 'New appointment',
  'Patients en attente': 'Waiting patients',
  'Rendez-vous terminés': 'Completed appointments',
  'Patients absents': 'Missed patients',
  'Voir le calendrier': 'View calendar',
  'Protection des données': 'Data protection',
  'Sauvegarde configurée': 'Backup configured',
  'Sauvegarde à configurer': 'Backup needs configuration',
  'Gérer les sauvegardes': 'Manage backups',
  'Configurer maintenant': 'Configure now',
  'Vos rendez-vous en un regard': 'Your appointments at a glance',
  'Aucun rendez-vous n’est prévu aujourd’hui.': 'No appointment is scheduled today.',
  'Recherchez et retrouvez rapidement chaque dossier.': 'Quickly search and find every patient file.',
  'Nom, téléphone ou numéro patient…': 'Name, phone or patient number…',
  'Nouveau patient': 'New patient',
  'Dossiers': 'Files',
  'Dernier docteur': 'Last doctor',
  'Prochain rendez-vous': 'Next appointment',
  'À compléter': 'To complete',
  'Aucun patient trouvé.': 'No patient found.',
  'Contact': 'Contact',
  'Solde': 'Balance',
  'Aucun résultat': 'No results',
  'Aucun patient enregistré': 'No patient recorded',
  'Essayez une autre orthographe ou un numéro de téléphone.': 'Try another spelling or phone number.',
  'Commencez par créer le premier dossier patient.': 'Start by creating the first patient file.',
  'Créer un patient': 'Create patient',
  'Informations patient': 'Patient information',
  'Informations médicales': 'Medical information',
  'Identité et contact': 'Identity and contact',
  'Données administratives et de contact': 'Administrative and contact information',
  'Antécédents médicaux': 'Medical history',
  'Alerte médicale': 'Medical alert',
  'Allergies': 'Allergies',
  'Maladies chroniques': 'Chronic conditions',
  'Médicaments actuels': 'Current medications',
  'Note médicale': 'Medical note',
  'Aperçu': 'Overview',
  'Plan général': 'General plan',
  'Traitements': 'Treatments',
  'Paiements reçus': 'Payments received',
  'Rendez-vous du patient': 'Patient appointments',
  'Ajouter un rendez-vous': 'Add appointment',
  'Sélectionnez un jour ou un créneau libre pour planifier le rendez-vous de ce patient.': 'Select a day or an available time slot to schedule this patient\'s appointment.',
  'Docteurs du patient': 'Patient’s doctors',
  'Suivi habituel et traitements enregistrés': 'Usual follow-up and recorded treatments',
  'Aucun docteur associé à un traitement.': 'No doctor is associated with a treatment.',
  'Nouveau traitement': 'New treatment',
  'Plans cliniques et avancement au fil des rendez-vous': 'Clinical plans and progress across appointments',
  'Tous les états': 'All statuses',
  'Tous les paiements': 'All payments',
  'Non facturé': 'Not invoiced',
  'Facturé · non payé': 'Invoiced · unpaid',
  'Paiement partiel': 'Partial payment',
  'Payé': 'Paid',
  'Aucun traitement': 'No treatment',
  'Aucun traitement correspondant': 'No matching treatment',
  'Créer un traitement': 'Create treatment',
  'Modifier le plan': 'Edit plan',
  'Ajouter un avancement': 'Add progress',
  'Supprimer le traitement': 'Delete treatment',
  'Confirmer la suppression': 'Confirm deletion',
  'Cette action retirera le traitement du dossier actif.': 'This action will remove the treatment from the active file.',
  'Il sera masqué du dossier clinique actif. Ses avancements, sa facture et ses paiements resteront conservés dans le journal financier et le journal d’activité.': 'It will be hidden from the active clinical file. Its progress, invoice and payments will remain in the financial and activity logs.',
  'Informations du traitement': 'Treatment information',
  'Date de début': 'Start date',
  'Docteur responsable': 'Responsible doctor',
  'Diagnostic (optionnel)': 'Diagnosis (optional)',
  'Objectif et plan général': 'Objective and general plan',
  'État initial du traitement': 'Initial treatment status',
  'Portée du traitement': 'Treatment scope',
  'Une dent': 'One tooth',
  'Un acte appliqué à une seule dent précise': 'One procedure applied to one specific tooth',
  'Traitement global': 'Global treatment',
  'Un seul acte et un seul prix pour toutes les dents': 'One procedure and one price for all teeth',
  'Aucune dent sélectionnée': 'No tooth selected',
  'Désélectionner': 'Clear selection',
  'Acte global': 'Global procedure',
  'Acte prévu pour la dent': 'Planned procedure for the tooth',
  'Acte': 'Procedure',
  'Prix global (DZD)': 'Global price (DZD)',
  'Prix par défaut (DZD)': 'Default price (DZD)',
  'Note optionnelle': 'Optional note',
  'Planifier un rendez-vous': 'Schedule an appointment',
  'Consultez le calendrier du docteur et choisissez un créneau libre.': 'View the doctor’s calendar and choose an available slot.',
  'Créneau sélectionné': 'Selected slot',
  'Durée': 'Duration',
  'Motif': 'Reason',
  'Nouvel avancement': 'New progress',
  'Séance et état général': 'Session and overall status',
  'Rendez-vous associé': 'Linked appointment',
  'Aucun rendez-vous': 'No appointment',
  'Avancement général (optionnel)': 'General progress (optional)',
  'État du traitement après cette séance': 'Treatment status after this session',
  'Dent concernée': 'Affected tooth',
  'Associée automatiquement': 'Linked automatically',
  'Planifier la prochaine séance': 'Schedule the next session',
  'Retour à l’avancement': 'Back to progress',
  'Enregistrer l’avancement': 'Save progress',
  'Historique des avancements': 'Progress history',
  'Aucun avancement enregistré.': 'No progress recorded.',
  'Estimation': 'Estimate',
  'Facturé': 'Invoiced',
  'Payé pour le traitement': 'Paid for treatment',
  'prix prévu': 'planned price',
  'Traitements globaux': 'Global treatments',
  'Traitements par dent': 'Treatments by tooth',
  'Aucun traitement global enregistré.': 'No global treatment recorded.',
  'Aucun traitement enregistré sur une dent.': 'No tooth treatment recorded.',
  'Vue d’ensemble des dents traitées et des actes globaux du patient': 'Overview of treated teeth and the patient’s global procedures',
  'Dent avec historique ou modification visuelle': 'Tooth with history or visual modification',
  'Les actes compatibles sont superposés. Cliquez sur une dent pour afficher son historique.': 'Compatible procedures are stacked. Click a tooth to view its history.',
  'Encaisser un paiement': 'Record payment',
  'Paiement pour le docteur': 'Payment for doctor',
  'Sélectionner un docteur…': 'Select a doctor…',
  'Sélectionner un traitement…': 'Select a treatment…',
  'Montant reçu pour ce traitement (DZD)': 'Amount received for this treatment (DZD)',
  'Reste avant paiement': 'Remaining before payment',
  'Date du paiement': 'Payment date',
  'Note': 'Note',
  'Paiement en espèces…': 'Cash payment…',
  'Actes et tarifs': 'Procedures and prices',
  'Catalogue utilisé pour planifier les traitements dentaires.': 'Catalog used to plan dental treatments.',
  'Nouvel acte': 'New procedure',
  'Modifier l’acte': 'Edit procedure',
  'Nom de l’acte': 'Procedure name',
  'Effet sur le plan dentaire': 'Dental plan visual effect',
  'Actif': 'Active',
  'Archivé': 'Archived',
  'Aucun changement visuel': 'No visual change',
  'Traitement canalaire': 'Root canal treatment',
  'Extraction': 'Extraction',
  'Implant': 'Implant',
  'Couronne': 'Crown',
  'Tenon et faux-moignon': 'Post and core',
  'Facette': 'Veneer',
  'Scellement de sillons': 'Fissure sealant',
  'Obturation composite': 'Composite filling',
  'Obturation amalgame': 'Amalgam filling',
  'Inlay / Onlay': 'Inlay / Onlay',
  'Appareil orthodontique': 'Orthodontic appliance',
  'Bridge': 'Bridge',
  'Couronne provisoire': 'Temporary crown',
  'Comptes et permissions': 'Accounts and permissions',
  'Nouveau compte': 'New account',
  'Nom': 'Name',
  'Prénom': 'First name',
  'Téléphone': 'Phone',
  'Adresse': 'Address',
  'E-mail': 'Email',
  'Date de naissance': 'Date of birth',
  'Sexe': 'Gender',
  'Profession': 'Occupation',
  'Contact d’urgence': 'Emergency contact',
  'Femme': 'Female',
  'Homme': 'Male',
  'Autre': 'Other',
  'Rôle': 'Role',
  'Mot de passe': 'Password',
  'Nouveau mot de passe': 'New password',
  'Confirmer le nouveau mot de passe': 'Confirm new password',
  'Changer le mot de passe': 'Change password',
  'Mes informations': 'My information',
  'Enregistrer les modifications': 'Save changes',
  'Informations du cabinet': 'Clinic information',
  'Administration': 'Administration',
  'Configurez le fonctionnement de votre cabinet.': 'Configure how your clinic operates.',
  'Cabinet': 'Clinic',
  'Coordonnées et préférences': 'Contact details and preferences',
  'Actes et prix': 'Procedures and prices',
  'Catalogue de soins': 'Treatment catalog',
  'Utilisateurs': 'Users',
  'Sauvegardes': 'Backups',
  'Protection et restauration': 'Protection and restoration',
  'Nom du cabinet': 'Clinic name',
  'Nom du docteur': 'Doctor name',
  'Devise': 'Currency',
  'Logo et couleurs': 'Logo and colors',
  'Le recadrage et l’analyse des couleurs restent entièrement sur cet ordinateur.': 'Cropping and color analysis remain entirely on this computer.',
  'Importer un logo': 'Upload a logo',
  'Changer le logo': 'Change logo',
  'Votre cabinet': 'Your clinic',
  'Aperçu du menu': 'Menu preview',
  'Aperçu du thème': 'Theme preview',
  'Bouton principal': 'Primary button',
  'Champ de texte': 'Text field',
  'Texte d’aide et information secondaire': 'Helper text and secondary information',
  'Liste de sélection': 'Select field',
  'Zone de notes': 'Notes area',
  'Observation clinique…': 'Clinical observation…',
  'Champ désactivé': 'Disabled field',
  'Information non modifiable': 'Read-only information',
  'Contraste des couleurs': 'Color contrast',
  'Renforcez les couleurs de marque si certains textes ou éléments sont trop clairs.': 'Strengthen brand colors if some text or elements are too light.',
  'Plus doux': 'Softer',
  'Équilibré': 'Balanced',
  'Plus contrasté': 'Higher contrast',
  'Adapter au logo': 'Match logo colors',
  'Utiliser automatiquement les couleurs extraites.': 'Automatically use the extracted colors.',
  'Garder les couleurs DentalVision': 'Keep DentalVision colors',
  'Garder les couleurs Dentia': 'Keep DentalVision colors',
  'Changer uniquement le logo et le nom.': 'Only change the logo and clinic name.',
  'Revenir à DentalVision': 'Reset to DentalVision',
  'Revenir à Dentia': 'Reset to DentalVision',
  'Choix des couleurs de l’application': 'Application color choice',
  'Sans logo personnalisé, DentalVision et son thème vert restent utilisés.': 'Without a custom logo, DentalVision and its green theme remain in use.',
  'Sans logo personnalisé, Dentia et son thème vert restent utilisés.': 'Without a custom logo, DentalVision and its green theme remain in use.',
  'Sauvegarde et transfert': 'Backup and transfer',
  'Copie locale obligatoire': 'Required local copy',
  'Deuxième copie cloud': 'Second cloud copy',
  'Dossier local': 'Local folder',
  'Dossier cloud': 'Cloud folder',
  'Choisir le dossier local': 'Choose local folder',
  'Choisir le dossier cloud': 'Choose cloud folder',
  'Exporter le cabinet': 'Export clinic',
  'Restaurer une copie': 'Restore a backup',
  'Sauvegardes vérifiées': 'Verified backups',
  'Aucune sauvegarde créée.': 'No backup created.',
  'Archives vides': 'No archives',
  'Rechercher dans les archives…': 'Search archives…',
  'Les dossiers archivés restent conservés et traçables.': 'Archived files remain retained and traceable.',
  'Journal non modifiable': 'Read-only log',
  'Connexions, rendez-vous, traitements et paiements du cabinet.': 'Clinic logins, appointments, treatments and payments.',
  'Utilisateur, action ou type de dossier…': 'User, action or record type…',
  'Utilisateur': 'User',
  'Action…': 'Action…',
  'Activité': 'Activity',
  'Élément concerné': 'Related item',
  'Date et heure': 'Date and time',
  'Aucune opération trouvée': 'No activity found',
  'Traçabilité': 'Traceability',
  'Système': 'System',
  'Compte utilisateur': 'User account',
  'Dossier patient': 'Patient file',
  'Sauvegarde': 'Backup',
  'Rendez-vous créé': 'Appointment created',
  'Rendez-vous modifié': 'Appointment updated',
  'Ordre des rendez-vous modifié': 'Appointment order updated',
  'Statut du rendez-vous': 'Appointment status',
  'Traitement créé': 'Treatment created',
  'Traitement modifié': 'Treatment updated',
  'Traitement supprimé': 'Treatment deleted',
  'Avancement ajouté': 'Progress added',
  'Traitement terminé': 'Treatment completed',
  'Paiement encaissé': 'Payment collected',
  'Paiement annulé': 'Payment cancelled',
  'Verrouillage': 'Lock',
  'Échec de connexion': 'Failed sign-in',
  'Conservation': 'Retention',
  'Les patients archivés apparaîtront ici sans être supprimés.': 'Archived patients will appear here without being deleted.',
  'En attente': 'Waiting',
  'Confirmé': 'Confirmed',
  'Terminé': 'Completed',
  'Terminée': 'Completed',
  'Annulé': 'Cancelled',
  'Absent': 'Missed',
  'Planifié': 'Planned',
  'En cours': 'In progress',
  'En pause': 'Paused',
  'Sous surveillance': 'Monitoring',
  'À faire': 'To do',
  'Page précédente': 'Previous page',
  'Page suivante': 'Next page',
  'Pagination': 'Pagination',
  'Ouverture sécurisée du cabinet…': 'Securely opening the clinic…',
  'Connexion': 'Sign in',
  'Déconnexion': 'Sign out',
  'Ouvrir la session': 'Sign in',
  'Bienvenue chez': 'Welcome to',
  'Accès développeur': 'Developer access',
  'Code d’accès': 'Access code',
  'Autoriser cette installation': 'Authorize this installation',
  'Première utilisation': 'First use',
  'Créer le compte': 'Create account'
}

const dynamicTranslations: Array<[RegExp, string]> = [
  [/^(\d+) paiement\(s\)$/, '$1 payment(s)'],
  [/^(\d+) résultat\(s\)$/, '$1 result(s)'],
  [/^(\d+) patient\(s\)$/, '$1 patient(s)'],
  [/^(\d+) dossier\(s\)$/, '$1 file(s)'],
  [/^(\d+) opération\(s\)$/, '$1 activity item(s)'],
  [/^(\d+) rendez-vous planifié\(s\)$/, '$1 scheduled appointment(s)'],
  [/^(\d+) rendez-vous terminé\(s\)$/, '$1 completed appointment(s)'],
  [/^(\d+) rendez-vous$/, '$1 appointments'],
  [/^(\d+) dent\(s\) traitée\(s\)$/, '$1 treated tooth/teeth'],
  [/^Dent (\d+)$/, 'Tooth $1'],
  [/^Dent (\d+) sélectionnée$/, 'Tooth $1 selected'],
  [/^Historique de la dent (\d+)$/, 'Tooth $1 history'],
  [/^Facturé (.+)$/, 'Invoiced $1'],
  [/^Reste (.+)$/, 'Remaining $1'],
  [/^Payé intégralement$/, 'Paid in full'],
  [/^Page (\d+) \/ (\d+)$/, 'Page $1 / $2'],
  [/^(\d+)–(\d+) sur (\d+)$/, '$1–$2 of $3'],
  [/^Semaine du (.+) au (.+)$/, 'Week from $1 to $2'],
  [/^Semaine du (.+)$/, 'Week of $1'],
  [/^\+ (\d+) autre\(s\)$/, '+ $1 more'],
  [/^Né\(e\) le (.+)$/, 'Born $1'],
  [/^début (.+)$/, 'start $1'],
  [/^dernière séance (.+)$/, 'last session $1'],
  [/^Solde (.+)$/, 'Balance $1']
]

export function storedLanguage(): AppLanguage {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'en' ? 'en' : 'fr'
  } catch {
    return 'fr'
  }
}

export function translateUiText(value: string, language: AppLanguage): string {
  if (language === 'fr' || !value.trim()) return value
  const leading = value.match(/^\s*/)?.[0] || ''
  const trailing = value.match(/\s*$/)?.[0] || ''
  const core = value.trim()
  const exact = english[core]
  if (exact) return `${leading}${exact}${trailing}`
  for (const [pattern, replacement] of dynamicTranslations) {
    if (pattern.test(core)) return `${leading}${core.replace(pattern, replacement)}${trailing}`
  }
  return value
}

type LanguageContextValue = {
  language: AppLanguage
  setLanguage: (language: AppLanguage) => void
  t: (value: string) => string
}

const LanguageContext = createContext<LanguageContextValue>({
  language: 'fr',
  setLanguage: () => undefined,
  t: (value) => value
})

const textState = new WeakMap<Text, { source: string; rendered: string }>()
const attributeState = new WeakMap<Element, Map<string, { source: string; rendered: string }>>()
const translatedAttributes = ['placeholder', 'title', 'aria-label', 'alt']

function translateTextNode(node: Text, language: AppLanguage): void {
  const parent = node.parentElement
  if (!parent || parent.closest('[data-i18n-ignore="true"], script, style')) return
  const current = node.nodeValue || ''
  const previous = textState.get(node)
  const source = previous && (current === previous.source || current === previous.rendered)
    ? previous.source
    : current
  const rendered = translateUiText(source, language)
  textState.set(node, { source, rendered })
  if (current !== rendered) node.nodeValue = rendered
}

function translateElementAttributes(element: Element, language: AppLanguage): void {
  let states = attributeState.get(element)
  if (!states) {
    states = new Map()
    attributeState.set(element, states)
  }
  for (const attribute of translatedAttributes) {
    if (!element.hasAttribute(attribute)) continue
    const current = element.getAttribute(attribute) || ''
    const previous = states.get(attribute)
    const source = previous && (current === previous.source || current === previous.rendered)
      ? previous.source
      : current
    const rendered = translateUiText(source, language)
    states.set(attribute, { source, rendered })
    if (current !== rendered) element.setAttribute(attribute, rendered)
  }
}

function translateTree(root: Node, language: AppLanguage): void {
  if (root.nodeType === Node.TEXT_NODE) {
    translateTextNode(root as Text, language)
    return
  }
  if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) return
  if (root instanceof Element) translateElementAttributes(root, language)
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT)
  let current = walker.nextNode()
  while (current) {
    if (current.nodeType === Node.TEXT_NODE) translateTextNode(current as Text, language)
    else translateElementAttributes(current as Element, language)
    current = walker.nextNode()
  }
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, updateLanguage] = useState<AppLanguage>(storedLanguage)

  const setLanguage = (nextLanguage: AppLanguage) => {
    window.localStorage.setItem(STORAGE_KEY, nextLanguage)
    updateLanguage(nextLanguage)
  }

  useEffect(() => {
    document.documentElement.lang = language
    translateTree(document.body, language)
    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === 'characterData') translateTree(mutation.target, language)
        if (mutation.type === 'attributes') translateElementAttributes(mutation.target as Element, language)
        for (const node of mutation.addedNodes) translateTree(node, language)
      }
    })
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: translatedAttributes
    })
    return () => observer.disconnect()
  }, [language])

  const value = useMemo<LanguageContextValue>(() => ({
    language,
    setLanguage,
    t: (text) => translateUiText(text, language)
  }), [language])

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext)
}
