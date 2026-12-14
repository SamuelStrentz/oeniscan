// =====================================================================
//  OENISCAN — référentiel de départ du moteur sans IA
//  Complété automatiquement par les fiches validées de la base.
// =====================================================================

export const APPELLATIONS = [
  // Alsace
  'Alsace', 'Alsace Grand Cru', 'Crémant d\'Alsace',
  // Beaujolais
  'Beaujolais', 'Beaujolais-Villages', 'Brouilly', 'Côte de Brouilly', 'Chénas', 'Chiroubles', 'Fleurie',
  'Juliénas', 'Morgon', 'Moulin-à-Vent', 'Régnié', 'Saint-Amour', 'Coteaux du Lyonnais',
  // Bourgogne
  'Bourgogne', 'Bourgogne Aligoté', 'Bourgogne Passe-Tout-Grains', 'Coteaux Bourguignons', 'Crémant de Bourgogne',
  'Chablis', 'Chablis Premier Cru', 'Chablis Grand Cru', 'Petit Chablis', 'Irancy', 'Saint-Bris',
  'Marsannay', 'Fixin', 'Gevrey-Chambertin', 'Chambertin', 'Morey-Saint-Denis', 'Clos de la Roche',
  'Chambolle-Musigny', 'Musigny', 'Bonnes-Mares', 'Vougeot', 'Clos de Vougeot', 'Vosne-Romanée',
  'Romanée-Conti', 'La Tâche', 'Richebourg', 'Échezeaux', 'Grands-Échezeaux', 'Nuits-Saint-Georges',
  'Côte de Nuits-Villages', 'Hautes-Côtes de Nuits', 'Ladoix', 'Aloxe-Corton', 'Corton', 'Corton-Charlemagne',
  'Pernand-Vergelesses', 'Savigny-lès-Beaune', 'Chorey-lès-Beaune', 'Beaune', 'Côte de Beaune',
  'Côte de Beaune-Villages', 'Hautes-Côtes de Beaune', 'Pommard', 'Volnay', 'Monthélie', 'Auxey-Duresses',
  'Saint-Romain', 'Meursault', 'Puligny-Montrachet', 'Chassagne-Montrachet', 'Montrachet',
  'Bâtard-Montrachet', 'Saint-Aubin', 'Santenay', 'Maranges', 'Rully', 'Mercurey', 'Givry', 'Montagny',
  'Bouzeron', 'Mâcon', 'Mâcon-Villages', 'Viré-Clessé', 'Pouilly-Fuissé', 'Pouilly-Loché', 'Pouilly-Vinzelles',
  'Saint-Véran',
  // Champagne
  'Champagne', 'Coteaux Champenois', 'Rosé des Riceys',
  // Jura, Savoie, Bugey
  'Arbois', 'Château-Chalon', 'Côtes du Jura', 'L\'Étoile', 'Crémant du Jura', 'Macvin du Jura',
  'Savoie', 'Roussette de Savoie', 'Seyssel', 'Crépy', 'Bugey', 'Roussette du Bugey',
  // Vallée du Rhône
  'Côtes du Rhône', 'Côtes du Rhône Villages', 'Côte-Rôtie', 'Condrieu', 'Château-Grillet', 'Saint-Joseph',
  'Crozes-Hermitage', 'Hermitage', 'Cornas', 'Saint-Péray', 'Châteauneuf-du-Pape', 'Gigondas', 'Vacqueyras',
  'Rasteau', 'Cairanne', 'Vinsobres', 'Beaumes-de-Venise', 'Muscat de Beaumes-de-Venise', 'Lirac', 'Tavel',
  'Ventoux', 'Luberon', 'Costières de Nîmes', 'Grignan-les-Adhémar', 'Clairette de Die', 'Crémant de Die',
  'Châtillon-en-Diois', 'Duché d\'Uzès', 'Côtes du Vivarais',
  // Provence, Corse
  'Côtes de Provence', 'Coteaux d\'Aix-en-Provence', 'Coteaux Varois en Provence', 'Bandol', 'Cassis',
  'Bellet', 'Palette', 'Les Baux-de-Provence', 'Pierrevert',
  'Corse', 'Ajaccio', 'Patrimonio', 'Muscat du Cap Corse',
  // Languedoc-Roussillon
  'Languedoc', 'Corbières', 'Corbières-Boutenac', 'Minervois', 'Minervois-La Livinière', 'Fitou', 'Faugères',
  'Saint-Chinian', 'Pic Saint-Loup', 'Terrasses du Larzac', 'La Clape', 'Picpoul de Pinet', 'Malepère',
  'Cabardès', 'Limoux', 'Blanquette de Limoux', 'Crémant de Limoux', 'Clairette du Languedoc',
  'Muscat de Frontignan', 'Muscat de Lunel', 'Muscat de Mireval', 'Muscat de Saint-Jean-de-Minervois',
  'Côtes du Roussillon', 'Côtes du Roussillon Villages', 'Collioure', 'Banyuls', 'Banyuls Grand Cru',
  'Maury', 'Rivesaltes', 'Muscat de Rivesaltes',
  // Sud-Ouest
  'Bergerac', 'Côtes de Bergerac', 'Monbazillac', 'Pécharmant', 'Montravel', 'Saussignac', 'Rosette',
  'Cahors', 'Madiran', 'Pacherenc du Vic-Bilh', 'Jurançon', 'Béarn', 'Irouléguy', 'Gaillac', 'Fronton',
  'Marcillac', 'Buzet', 'Côtes de Duras', 'Côtes du Marmandais', 'Saint-Mont', 'Tursan', 'Brulhois',
  'Entraygues-Le Fel', 'Estaing',
  // Bordeaux
  'Bordeaux', 'Bordeaux Supérieur', 'Bordeaux Clairet', 'Crémant de Bordeaux', 'Entre-Deux-Mers', 'Graves',
  'Graves Supérieures', 'Pessac-Léognan', 'Sauternes', 'Barsac', 'Cérons', 'Loupiac', 'Cadillac',
  'Sainte-Croix-du-Mont', 'Médoc', 'Haut-Médoc', 'Margaux', 'Moulis-en-Médoc', 'Listrac-Médoc', 'Saint-Julien',
  'Pauillac', 'Saint-Estèphe', 'Saint-Émilion', 'Saint-Émilion Grand Cru', 'Montagne-Saint-Émilion',
  'Lussac-Saint-Émilion', 'Puisseguin-Saint-Émilion', 'Saint-Georges-Saint-Émilion', 'Pomerol',
  'Lalande-de-Pomerol', 'Fronsac', 'Canon-Fronsac', 'Côtes de Bourg', 'Blaye', 'Blaye Côtes de Bordeaux',
  'Castillon Côtes de Bordeaux', 'Francs Côtes de Bordeaux', 'Cadillac Côtes de Bordeaux', 'Côtes de Bordeaux',
  'Premières Côtes de Bordeaux',
  // Loire
  'Muscadet', 'Muscadet Sèvre et Maine', 'Gros Plant du Pays Nantais', 'Anjou', 'Anjou Villages',
  'Rosé d\'Anjou', 'Cabernet d\'Anjou', 'Coteaux du Layon', 'Bonnezeaux', 'Quarts de Chaume', 'Savennières',
  'Saumur', 'Saumur-Champigny', 'Crémant de Loire', 'Touraine', 'Chinon', 'Bourgueil',
  'Saint-Nicolas-de-Bourgueil', 'Vouvray', 'Montlouis-sur-Loire', 'Cheverny', 'Cour-Cheverny', 'Jasnières',
  'Valençay', 'Sancerre', 'Pouilly-Fumé', 'Pouilly-sur-Loire', 'Menetou-Salon', 'Quincy', 'Reuilly',
  'Coteaux du Giennois', 'Côte Roannaise', 'Côtes du Forez', 'Saint-Pourçain', 'Orléans', 'Fiefs Vendéens',
];

export const CEPAGES = [
  'Pinot Noir', 'Pinot Gris', 'Pinot Blanc', 'Pinot Meunier', 'Meunier', 'Chardonnay', 'Aligoté', 'Gamay',
  'Syrah', 'Grenache', 'Grenache Noir', 'Grenache Blanc', 'Mourvèdre', 'Carignan', 'Cinsault', 'Counoise',
  'Viognier', 'Marsanne', 'Roussanne', 'Clairette', 'Bourboulenc', 'Picpoul', 'Vermentino', 'Rolle',
  'Ugni Blanc', 'Muscat', 'Muscat à Petits Grains', 'Merlot', 'Cabernet Sauvignon', 'Cabernet Franc',
  'Petit Verdot', 'Malbec', 'Côt', 'Carménère', 'Sémillon', 'Sauvignon', 'Sauvignon Blanc', 'Sauvignon Gris',
  'Muscadelle', 'Colombard', 'Tannat', 'Fer Servadou', 'Négrette', 'Duras', 'Mauzac', 'Len de l\'El',
  'Petit Manseng', 'Gros Manseng', 'Courbu', 'Chenin', 'Chenin Blanc', 'Melon de Bourgogne', 'Pineau d\'Aunis',
  'Grolleau', 'Romorantin', 'Riesling', 'Gewurztraminer', 'Sylvaner', 'Savagnin', 'Poulsard', 'Trousseau',
  'Jacquère', 'Altesse', 'Mondeuse', 'Persan', 'Nielluccio', 'Sciaccarellu', 'Macabeu', 'Tibouren',
  'Caladoc', 'Marselan', 'Arinarnoa', 'Egiodola', 'Baroque', 'Prunelard',
];

// Code département → [nom, région]
export const DEPARTEMENTS = {
  '01': ['Ain', 'Auvergne-Rhône-Alpes'], '02': ['Aisne', 'Hauts-de-France'], '03': ['Allier', 'Auvergne-Rhône-Alpes'],
  '04': ['Alpes-de-Haute-Provence', 'Provence-Alpes-Côte d\'Azur'], '05': ['Hautes-Alpes', 'Provence-Alpes-Côte d\'Azur'],
  '06': ['Alpes-Maritimes', 'Provence-Alpes-Côte d\'Azur'], '07': ['Ardèche', 'Auvergne-Rhône-Alpes'],
  '08': ['Ardennes', 'Grand Est'], '09': ['Ariège', 'Occitanie'], '10': ['Aube', 'Grand Est'], '11': ['Aude', 'Occitanie'],
  '12': ['Aveyron', 'Occitanie'], '13': ['Bouches-du-Rhône', 'Provence-Alpes-Côte d\'Azur'], '14': ['Calvados', 'Normandie'],
  '15': ['Cantal', 'Auvergne-Rhône-Alpes'], '16': ['Charente', 'Nouvelle-Aquitaine'], '17': ['Charente-Maritime', 'Nouvelle-Aquitaine'],
  '18': ['Cher', 'Centre-Val de Loire'], '19': ['Corrèze', 'Nouvelle-Aquitaine'], '2A': ['Corse-du-Sud', 'Corse'],
  '2B': ['Haute-Corse', 'Corse'], '21': ['Côte-d\'Or', 'Bourgogne-Franche-Comté'], '22': ['Côtes-d\'Armor', 'Bretagne'],
  '23': ['Creuse', 'Nouvelle-Aquitaine'], '24': ['Dordogne', 'Nouvelle-Aquitaine'], '25': ['Doubs', 'Bourgogne-Franche-Comté'],
  '26': ['Drôme', 'Auvergne-Rhône-Alpes'], '27': ['Eure', 'Normandie'], '28': ['Eure-et-Loir', 'Centre-Val de Loire'],
  '29': ['Finistère', 'Bretagne'], '30': ['Gard', 'Occitanie'], '31': ['Haute-Garonne', 'Occitanie'], '32': ['Gers', 'Occitanie'],
  '33': ['Gironde', 'Nouvelle-Aquitaine'], '34': ['Hérault', 'Occitanie'], '35': ['Ille-et-Vilaine', 'Bretagne'],
  '36': ['Indre', 'Centre-Val de Loire'], '37': ['Indre-et-Loire', 'Centre-Val de Loire'], '38': ['Isère', 'Auvergne-Rhône-Alpes'],
  '39': ['Jura', 'Bourgogne-Franche-Comté'], '40': ['Landes', 'Nouvelle-Aquitaine'], '41': ['Loir-et-Cher', 'Centre-Val de Loire'],
  '42': ['Loire', 'Auvergne-Rhône-Alpes'], '43': ['Haute-Loire', 'Auvergne-Rhône-Alpes'], '44': ['Loire-Atlantique', 'Pays de la Loire'],
  '45': ['Loiret', 'Centre-Val de Loire'], '46': ['Lot', 'Occitanie'], '47': ['Lot-et-Garonne', 'Nouvelle-Aquitaine'],
  '48': ['Lozère', 'Occitanie'], '49': ['Maine-et-Loire', 'Pays de la Loire'], '50': ['Manche', 'Normandie'],
  '51': ['Marne', 'Grand Est'], '52': ['Haute-Marne', 'Grand Est'], '53': ['Mayenne', 'Pays de la Loire'],
  '54': ['Meurthe-et-Moselle', 'Grand Est'], '55': ['Meuse', 'Grand Est'], '56': ['Morbihan', 'Bretagne'],
  '57': ['Moselle', 'Grand Est'], '58': ['Nièvre', 'Bourgogne-Franche-Comté'], '59': ['Nord', 'Hauts-de-France'],
  '60': ['Oise', 'Hauts-de-France'], '61': ['Orne', 'Normandie'], '62': ['Pas-de-Calais', 'Hauts-de-France'],
  '63': ['Puy-de-Dôme', 'Auvergne-Rhône-Alpes'], '64': ['Pyrénées-Atlantiques', 'Nouvelle-Aquitaine'],
  '65': ['Hautes-Pyrénées', 'Occitanie'], '66': ['Pyrénées-Orientales', 'Occitanie'], '67': ['Bas-Rhin', 'Grand Est'],
  '68': ['Haut-Rhin', 'Grand Est'], '69': ['Rhône', 'Auvergne-Rhône-Alpes'], '70': ['Haute-Saône', 'Bourgogne-Franche-Comté'],
  '71': ['Saône-et-Loire', 'Bourgogne-Franche-Comté'], '72': ['Sarthe', 'Pays de la Loire'], '73': ['Savoie', 'Auvergne-Rhône-Alpes'],
  '74': ['Haute-Savoie', 'Auvergne-Rhône-Alpes'], '75': ['Paris', 'Île-de-France'], '76': ['Seine-Maritime', 'Normandie'],
  '77': ['Seine-et-Marne', 'Île-de-France'], '78': ['Yvelines', 'Île-de-France'], '79': ['Deux-Sèvres', 'Nouvelle-Aquitaine'],
  '80': ['Somme', 'Hauts-de-France'], '81': ['Tarn', 'Occitanie'], '82': ['Tarn-et-Garonne', 'Occitanie'],
  '83': ['Var', 'Provence-Alpes-Côte d\'Azur'], '84': ['Vaucluse', 'Provence-Alpes-Côte d\'Azur'],
  '85': ['Vendée', 'Pays de la Loire'], '86': ['Vienne', 'Nouvelle-Aquitaine'], '87': ['Haute-Vienne', 'Nouvelle-Aquitaine'],
  '88': ['Vosges', 'Grand Est'], '89': ['Yonne', 'Bourgogne-Franche-Comté'], '90': ['Territoire de Belfort', 'Bourgogne-Franche-Comté'],
  '91': ['Essonne', 'Île-de-France'], '92': ['Hauts-de-Seine', 'Île-de-France'], '93': ['Seine-Saint-Denis', 'Île-de-France'],
  '94': ['Val-de-Marne', 'Île-de-France'], '95': ['Val-d\'Oise', 'Île-de-France'],
};
