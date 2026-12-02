import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase.js';
import {
  ShieldCheck,
  Plus,
  Trash2,
  Edit2,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Download,
  ClipboardCheck,
  FolderCog,
  BarChart3,
  Search,
  Save,
  X
} from 'lucide-react';

export default function App() {
  const currentYear = new Date().getFullYear();
  const [activeTab, setActiveTab] = useState('recap');
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Données Supabase
  const [categories, setCategories] = useState([]);
  const [equipements, setEquipements] = useState([]);
  const [controles, setControles] = useState([]);

  // Filtres parc
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCat, setFilterCat] = useState('ALL');

  // Formulaire nouvel équipement
  const [showAddEquip, setShowAddEquip] = useState(false);
  const [newEquip, setNewEquip] = useState({
    categorie_id: '',
    reference: '',
    detail_tension: '',
    affectation: '',
    date_mise_en_service: new Date().toISOString().split('T')[0],
  });

  // Modale enregistrement contrôle
  const [controlTarget, setControlTarget] = useState(null);
  const [newControl, setNewControl] = useState({
    date_controle: new Date().toISOString().split('T')[0],
    controleur: '',
    resultat: 'Conforme',
    commentaire: '',
  });

  // Gestion des catégories (Ajout & Édition)
  const [newCatName, setNewCatName] = useState('');
  const [newCatFreq, setNewCatFreq] = useState(12);
  const [editingCatId, setEditingCatId] = useState(null);
  const [editCatName, setEditCatName] = useState('');
  const [editCatFreq, setEditCatFreq] = useState(12);

  const fetchAllData = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [catRes, eqRes, ctrlRes] = await Promise.all([
        supabase.from('epi_categories').select('*').order('nom', { ascending: true }),
        supabase.from('epi_equipements').select('*').order('reference', { ascending: true }),
        supabase.from('epi_controles').select('*').order('date_controle', { ascending: false }),
      ]);

      if (catRes.error) throw catRes.error;
      if (eqRes.error) throw eqRes.error;
      if (ctrlRes.error) throw ctrlRes.error;

      setCategories(catRes.data || []);
      setEquipements(eqRes.data || []);
      setControles(ctrlRes.data || []);

      if (catRes.data?.length > 0 && !newEquip.categorie_id) {
        setNewEquip((prev) => ({ ...prev, categorie_id: catRes.data[0].id }));
      }
    } catch (err) {
      setErrorMsg('Erreur de connexion à Supabase : ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData();
  }, []);

  // --- STATISTIQUES & RÉCAPITULATIF ANNUEL ---

  const catMap = useMemo(() => {
    const map = {};
    categories.forEach((c) => {
      map[c.id] = c;
    });
    return map;
  }, [categories]);

  const latestControlByEquip = useMemo(() => {
    const map = {};
    controles.forEach((c) => {
      if (!map[c.equipement_id] || c.date_controle > map[c.equipement_id].date_controle) {
        map[c.equipement_id] = c;
      }
    });
    return map;
  }, [controles]);

  const controlesAnnee = useMemo(() => {
    return controles.filter((c) => {
      if (!c.date_controle) return false;
      return new Date(c.date_controle).getFullYear() === Number(selectedYear);
    });
  }, [controles, selectedYear]);

  const totalEpiControlesAnnee = useMemo(() => {
    const uniqueIds = new Set(controlesAnnee.map((c) => c.equipement_id));
    return uniqueIds.size;
  }, [controlesAnnee]);

  const actifsEquipements = useMemo(
    () => equipements.filter((e) => e.statut !== 'Rebut'),
    [equipements]
  );

  const recapParCategorie = useMemo(() => {
    return categories.map((cat) => {
      const eqsCat = equipements.filter((e) => e.categorie_id === cat.id);
      const eqIdsCat = new Set(eqsCat.map((e) => e.id));
      const ctrlsCatAnnee = controlesAnnee.filter((c) => eqIdsCat.has(c.equipement_id));
      const uniqueControlledIds = new Set(ctrlsCatAnnee.map((c) => c.equipement_id));
      const nonConformesAnnee = ctrlsCatAnnee.filter((c) => c.resultat !== 'Conforme').length;

      return {
        ...cat,
        totalParc: eqsCat.filter((e) => e.statut !== 'Rebut').length,
        totalControlesUniques: uniqueControlledIds.size,
        nbPassagesControle: ctrlsCatAnnee.length,
        nonConformesAnnee,
      };
    });
  }, [categories, equipements, controlesAnnee]);

  // --- ACTIONS CATÉGORIES ---

  const handleAddCategory = async (e) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const { error } = await supabase.from('epi_categories').insert([
      { nom: newCatName.trim(), frequence_mois: Number(newCatFreq) || 12 },
    ]);
    if (error) {
      alert('Impossible d’ajouter la catégorie : ' + error.message);
      return;
    }
    setNewCatName('');
    setNewCatFreq(12);
    fetchAllData();
  };

  const startEditCategory = (cat) => {
    setEditingCatId(cat.id);
    setEditCatName(cat.nom);
    setEditCatFreq(cat.frequence_mois || 12);
  };

  const handleUpdateCategory = async (id) => {
    if (!editCatName.trim()) return;
    const { error } = await supabase
      .from('epi_categories')
      .update({ nom: editCatName.trim(), frequence_mois: Number(editCatFreq) || 12 })
      .eq('id', id);

    if (error) {
      alert('Erreur lors de la modification : ' + error.message);
      return;
    }
    setEditingCatId(null);
    fetchAllData();
  };

  const handleDeleteCategory = async (id, nom) => {
    const linkedCount = equipements.filter((e) => e.categorie_id === id).length;
    if (linkedCount > 0) {
      alert(
        `Impossible de supprimer "${nom}" car ${linkedCount} équipement(s) y sont rattachés. Supprimez ou modifiez ces équipements d'abord.`
      );
      return;
    }
    if (!window.confirm(`Supprimer définitivement la catégorie "${nom}" ?`)) return;

    const { error } = await supabase.from('epi_categories').delete().eq('id', id);
    if (error) {
      alert('Erreur lors de la suppression : ' + error.message);
      return;
    }
    fetchAllData();
  };

  // --- ACTIONS ÉQUIPEMENTS ---

  const handleAddEquipement = async (e) => {
    e.preventDefault();
    if (!newEquip.reference.trim() || !newEquip.categorie_id) return;

    const { error } = await supabase.from('epi_equipements').insert([
      {
        categorie_id: newEquip.categorie_id,
        reference: newEquip.reference.trim(),
        detail_tension: newEquip.detail_tension.trim(),
        affectation: newEquip.affectation.trim(),
        date_mise_en_service: newEquip.date_mise_en_service || null,
        statut: 'Actif',
      },
    ]);

    if (error) {
      alert('Erreur ajout équipement : ' + error.message);
      return;
    }
    setNewEquip({
      categorie_id: categories[0]?.id || '',
      reference: '',
      detail_tension: '',
      affectation: '',
      date_mise_en_service: new Date().toISOString().split('T')[0],
    });
    setShowAddEquip(false);
    fetchAllData();
  };

  const handleDeleteEquipement = async (id, ref) => {
    if (!window.confirm(`Supprimer l'EPI "${ref}" et tout son historique de contrôle ?`)) return;
    const { error } = await supabase.from('epi_equipements').delete().eq('id', id);
    if (error) {
      alert('Erreur suppression : ' + error.message);
      return;
    }
    fetchAllData();
  };

  // --- ACTIONS CONTRÔLES ---

  const openControlModal = (equip) => {
    setControlTarget(equip);
    setNewControl({
      date_controle: new Date().toISOString().split('T')[0],
      controleur: '',
      resultat: 'Conforme',
      commentaire: '',
    });
  };

  const handleSaveControl = async (e) => {
    e.preventDefault();
    if (!controlTarget || !newControl.controleur.trim()) return;

    const cat = catMap[controlTarget.categorie_id];
    const freqMois = cat?.frequence_mois || 12;
    const d = new Date(newControl.date_controle);
    d.setMonth(d.getMonth() + freqMois);
    const prochainControle =
      newControl.resultat === 'Conforme' ? d.toISOString().split('T')[0] : null;

    const { error } = await supabase.from('epi_controles').insert([
      {
        equipement_id: controlTarget.id,
        date_controle: newControl.date_controle,
        controleur: newControl.controleur.trim(),
        resultat: newControl.resultat,
        prochain_controle: prochainControle,
        commentaire: newControl.commentaire.trim(),
      },
    ]);

    if (error) {
      alert('Erreur enregistrement contrôle : ' + error.message);
      return;
    }

    const nextStatut = newControl.resultat === 'Conforme' ? 'Actif' : 'Rebut';
    await supabase
      .from('epi_equipements')
      .update({ statut: nextStatut })
      .eq('id', controlTarget.id);

    setControlTarget(null);
    fetchAllData();
  };

  // --- EXPORT CSV ANNUEL ---

  const exportAnnualCSV = () => {
    const headers = [
      'Annee',
      'Date Controle',
      'Categorie',
      'Reference EPI',
      'Tension / Classe',
      'Affectation',
      'Controleur',
      'Resultat',
      'Prochain Controle',
      'Commentaire',
    ];

    const rows = controlesAnnee.map((c) => {
      const eq = equipements.find((e) => e.id === c.equipement_id) || {};
      const cat = catMap[eq.categorie_id] || {};
      return [
        selectedYear,
        c.date_controle,
        `"${(cat.nom || '').replace(/"/g, '""')}"`,
        `"${(eq.reference || '').replace(/"/g, '""')}"`,
        `"${(eq.detail_tension || '').replace(/"/g, '""')}"`,
        `"${(eq.affectation || '').replace(/"/g, '""')}"`,
        `"${(c.controleur || '').replace(/"/g, '""')}"`,
        `"${(c.resultat || '').replace(/"/g, '""')}"`,
        c.prochain_controle || '',
        `"${(c.commentaire || '').replace(/"/g, '""')}"`,
      ].join(';');
    });

    const csvContent = '\uFEFF' + [headers.join(';'), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Teepi_Services_Recap_EPI_${selectedYear}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const filteredEquipements = useMemo(() => {
    return equipements.filter((eq) => {
      const matchCat = filterCat === 'ALL' || eq.categorie_id === filterCat;
      const q = searchTerm.toLowerCase();
      const matchSearch =
        !q ||
        eq.reference?.toLowerCase().includes(q) ||
        eq.affectation?.toLowerCase().includes(q) ||
        eq.detail_tension?.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }, [equipements, filterCat, searchTerm]);

  const availableYears = [currentYear + 1, currentYear, currentYear - 1, currentYear - 2];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <header className="bg-slate-900 text-white shadow-md">
        <div className="max-w-6xl mx-auto px-4 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="bg-amber-500 text-slate-900 p-2 rounded-lg">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">Teepi Services — Registre EPI</h1>
              <p className="text-xs text-slate-300">
                Suivi des vérifications périodiques & récapitulatif annuel
              </p>
            </div>
          </div>

          <nav className="flex gap-1 bg-slate-800 p-1 rounded-lg">
            <button
              onClick={() => setActiveTab('recap')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition ${
                activeTab === 'recap'
                  ? 'bg-amber-500 text-slate-900'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              Récap Annuel
            </button>
            <button
              onClick={() => setActiveTab('parc')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition ${
                activeTab === 'parc'
                  ? 'bg-amber-500 text-slate-900'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <ClipboardCheck className="w-4 h-4" />
              Parc & Contrôles
            </button>
            <button
              onClick={() => setActiveTab('categories')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition ${
                activeTab === 'categories'
                  ? 'bg-amber-500 text-slate-900'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <FolderCog className="w-4 h-4" />
              Catégories
            </button>
          </nav>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6">
        {errorMsg && (
          <div className="mb-4 p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
            {errorMsg}
          </div>
        )}

        {loading ? (
          <div className="text-center py-12 text-slate-500">Chargement des données EPI...</div>
        ) : (
          <>
            {activeTab === 'recap' && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                  <div className="flex items-center gap-3">
                    <label className="text-sm font-semibold text-slate-700">Année du bilan :</label>
                    <select
                      value={selectedYear}
                      onChange={(e) => setSelectedYear(Number(e.target.value))}
                      className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm font-semibold bg-slate-50"
                    >
                      {availableYears.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    onClick={exportAnnualCSV}
                    className="inline-flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 rounded-lg text-sm font-medium transition"
                  >
                    <Download className="w-4 h-4" />
                    Exporter le registre {selectedYear} (CSV)
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                    <p className="text-sm text-slate-500 font-medium">
                      Totalité des EPI contrôlés ({selectedYear})
                    </p>
                    <div className="mt-2 flex items-baseline gap-2">
                      <span className="text-3xl font-bold text-emerald-600">
                        {totalEpiControlesAnnee}
                      </span>
                      <span className="text-sm text-slate-500">
                        / {actifsEquipements.length} EPI actifs
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      {controlesAnnee.length} vérification(s) enregistrée(s) en {selectedYear}
                    </p>
                  </div>

                  <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                    <p className="text-sm text-slate-500 font-medium">Taux de couverture annuel</p>
                    <div className="mt-2 flex items-baseline gap-2">
                      <span className="text-3xl font-bold text-slate-900">
                        {actifsEquipements.length > 0
                          ? Math.round((totalEpiControlesAnnee / actifsEquipements.length) * 100)
                          : 0}
                        %
                      </span>
                    </div>
                    <div className="w-full bg-slate-100 h-2 rounded-full mt-2 overflow-hidden">
                      <div
                        className="bg-emerald-500 h-full transition-all"
                        style={{
                          width: `${
                            actifsEquipements.length > 0
                              ? Math.min(
                                  100,
                                  Math.round(
                                    (totalEpiControlesAnnee / actifsEquipements.length) * 100
                                  )
                                )
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                  </div>

                  <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                    <p className="text-sm text-slate-500 font-medium">
                      Non-conformités / Rebuts ({selectedYear})
                    </p>
                    <div className="mt-2 flex items-baseline gap-2">
                      <span className="text-3xl font-bold text-rose-600">
                        {controlesAnnee.filter((c) => c.resultat !== 'Conforme').length}
                      </span>
                      <span className="text-sm text-slate-500">équipement(s) écarté(s)</span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      Catégories actives : {categories.length}
                    </p>
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200">
                    <h2 className="font-bold text-slate-800">
                      Récapitulatif par famille d'EPI — Année {selectedYear}
                    </h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="py-3 px-4 font-semibold">Catégorie EPI</th>
                          <th className="py-3 px-4 font-semibold text-center">Périodicité</th>
                          <th className="py-3 px-4 font-semibold text-center">Parc Actif</th>
                          <th className="py-3 px-4 font-semibold text-center">
                            EPI Contrôlés ({selectedYear})
                          </th>
                          <th className="py-3 px-4 font-semibold text-center">Total Contrôles</th>
                          <th className="py-3 px-4 font-semibold text-center">Non-conformes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {recapParCategorie.map((row) => (
                          <tr key={row.id} className="hover:bg-slate-50">
                            <td className="py-3 px-4 font-medium text-slate-900">{row.nom}</td>
                            <td className="py-3 px-4 text-center text-slate-500">
                              {row.frequence_mois} mois
                            </td>
                            <td className="py-3 px-4 text-center font-medium">{row.totalParc}</td>
                            <td className="py-3 px-4 text-center">
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700">
                                {row.totalControlesUniques} / {row.totalParc}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-center text-slate-600">
                              {row.nbPassagesControle}
                            </td>
                            <td className="py-3 px-4 text-center">
                              {row.nonConformesAnnee > 0 ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-700">
                                  {row.nonConformesAnnee}
                                </span>
                              ) : (
                                <span className="text-slate-400">0</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200">
                    <h2 className="font-bold text-slate-800">
                      Journal des contrôles effectués en {selectedYear} ({controlesAnnee.length})
                    </h2>
                  </div>
                  {controlesAnnee.length === 0 ? (
                    <p className="p-6 text-sm text-slate-500 text-center">
                      Aucun contrôle enregistré pour l'année {selectedYear}.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left">
                        <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                          <tr>
                            <th className="py-3 px-4">Date</th>
                            <th className="py-3 px-4">Équipement</th>
                            <th className="py-3 px-4">Catégorie</th>
                            <th className="py-3 px-4">Contrôleur</th>
                            <th className="py-3 px-4">Résultat</th>
                            <th className="py-3 px-4">Prochaine échéance</th>
                            <th className="py-3 px-4">Observation</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {controlesAnnee.map((ctrl) => {
                            const eq = equipements.find((e) => e.id === ctrl.equipement_id);
                            const cat = eq ? catMap[eq.categorie_id] : null;
                            return (
                              <tr key={ctrl.id} className="hover:bg-slate-50">
                                <td className="py-3 px-4 font-medium">{ctrl.date_controle}</td>
                                <td className="py-3 px-4 font-semibold text-slate-900">
                                  {eq?.reference || 'Équipement supprimé'}
                                </td>
                                <td className="py-3 px-4 text-slate-600">{cat?.nom || '-'}</td>
                                <td className="py-3 px-4">{ctrl.controleur}</td>
                                <td className="py-3 px-4">
                                  {ctrl.resultat === 'Conforme' ? (
                                    <span className="inline-flex items-center gap-1 text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full text-xs font-semibold">
                                      <CheckCircle2 className="w-3.5 h-3.5" /> Conforme
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full text-xs font-semibold">
                                      <XCircle className="w-3.5 h-3.5" /> {ctrl.resultat}
                                    </span>
                                  )}
                                </td>
                                <td className="py-3 px-4 text-slate-600">
                                  {ctrl.prochain_controle || 'Rebut'}
                                </td>
                                <td className="py-3 px-4 text-slate-500">
                                  {ctrl.commentaire || '-'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'parc' && (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row gap-3 justify-between">
                  <div className="flex flex-col sm:flex-row gap-3 flex-1">
                    <div className="relative flex-1 max-w-md">
                      <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Rechercher référence, véhicule, tension..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                      />
                    </div>
                    <select
                      value={filterCat}
                      onChange={(e) => setFilterCat(e.target.value)}
                      className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm"
                    >
                      <option value="ALL">Toutes les catégories ({equipements.length})</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nom}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    onClick={() => setShowAddEquip(!showAddEquip)}
                    className="inline-flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-600 text-slate-900 font-semibold px-4 py-2 rounded-lg text-sm transition"
                  >
                    <Plus className="w-4 h-4" />
                    Ajouter un EPI
                  </button>
                </div>

                {showAddEquip && (
                  <form
                    onSubmit={handleAddEquipement}
                    className="bg-white p-5 rounded-xl border border-amber-300 shadow-sm space-y-4"
                  >
                    <h3 className="font-bold text-slate-800">Nouvel équipement EPI</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Catégorie *
                        </label>
                        <select
                          required
                          value={newEquip.categorie_id}
                          onChange={(e) =>
                            setNewEquip({ ...newEquip, categorie_id: e.target.value })
                          }
                          className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                        >
                          {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.nom}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Référence / N° Série *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="ex: GANT-04 ou VAT-HTA-01"
                          value={newEquip.reference}
                          onChange={(e) =>
                            setNewEquip({ ...newEquip, reference: e.target.value })
                          }
                          className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Tension / Classe
                        </label>
                        <input
                          type="text"
                          placeholder="ex: Classe 0, HTA, BT..."
                          value={newEquip.detail_tension}
                          onChange={(e) =>
                            setNewEquip({ ...newEquip, detail_tension: e.target.value })
                          }
                          className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Affectation / Véhicule
                        </label>
                        <input
                          type="text"
                          placeholder="ex: Camion 1, Hugo..."
                          value={newEquip.affectation}
                          onChange={(e) =>
                            setNewEquip({ ...newEquip, affectation: e.target.value })
                          }
                          className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Mise en service
                        </label>
                        <input
                          type="date"
                          value={newEquip.date_mise_en_service}
                          onChange={(e) =>
                            setNewEquip({ ...newEquip, date_mise_en_service: e.target.value })
                          }
                          className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAddEquip(false)}
                        className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg"
                      >
                        Annuler
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-2 text-sm bg-slate-900 text-white font-medium rounded-lg hover:bg-slate-800"
                      >
                        Enregistrer l'EPI
                      </button>
                    </div>
                  </form>
                )}

                <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="py-3 px-4">Référence</th>
                          <th className="py-3 px-4">Catégorie</th>
                          <th className="py-3 px-4">Tension / Classe</th>
                          <th className="py-3 px-4">Affectation</th>
                          <th className="py-3 px-4">Dernier contrôle</th>
                          <th className="py-3 px-4">Échéance</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredEquipements.length === 0 ? (
                          <tr>
                            <td colSpan="7" className="py-8 text-center text-slate-500">
                              Aucun équipement enregistré. Clique sur « Ajouter un EPI ».
                            </td>
                          </tr>
                        ) : (
                          filteredEquipements.map((eq) => {
                            const lastCtrl = latestControlByEquip[eq.id];
                            const cat = catMap[eq.categorie_id];
                            const isLate =
                              lastCtrl?.prochain_controle &&
                              lastCtrl.prochain_controle < new Date().toISOString().split('T')[0];

                            return (
                              <tr key={eq.id} className="hover:bg-slate-50">
                                <td className="py-3 px-4 font-bold text-slate-900">
                                  {eq.reference}
                                  {eq.statut === 'Rebut' && (
                                    <span className="ml-2 text-xs bg-rose-100 text-rose-700 px-2 py-0.5 rounded-full">
                                      REBUT
                                    </span>
                                  )}
                                </td>
                                <td className="py-3 px-4">{cat?.nom || '-'}</td>
                                <td className="py-3 px-4 text-slate-600">
                                  {eq.detail_tension || '-'}
                                </td>
                                <td className="py-3 px-4 text-slate-600">
                                  {eq.affectation || '-'}
                                </td>
                                <td className="py-3 px-4">
                                  {lastCtrl ? (
                                    <div>
                                      <span className="font-medium">{lastCtrl.date_controle}</span>
                                      <span className="block text-xs text-slate-400">
                                        par {lastCtrl.controleur}
                                      </span>
                                    </div>
                                  ) : (
                                    <span className="text-xs text-amber-600 font-medium">
                                      Jamais contrôlé
                                    </span>
                                  )}
                                </td>
                                <td className="py-3 px-4">
                                  {eq.statut === 'Rebut' ? (
                                    <span className="text-rose-600 font-medium">Hors service</span>
                                  ) : lastCtrl?.prochain_controle ? (
                                    <span
                                      className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full ${
                                        isLate
                                          ? 'bg-rose-100 text-rose-700'
                                          : 'bg-emerald-50 text-emerald-700'
                                      }`}
                                    >
                                      {isLate && <AlertTriangle className="w-3 h-3" />}
                                      {lastCtrl.prochain_controle}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">-</span>
                                  )}
                                </td>
                                <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                                  <button
                                    onClick={() => openControlModal(eq)}
                                    className="inline-flex items-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg text-xs font-semibold transition"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Contrôler
                                  </button>
                                  <button
                                    onClick={() => handleDeleteEquipement(eq.id, eq.reference)}
                                    className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                                    title="Supprimer cet EPI"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'categories' && (
              <div className="max-w-3xl mx-auto space-y-6">
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                  <h2 className="font-bold text-slate-800 mb-3">
                    Ajouter une nouvelle catégorie d'EPI
                  </h2>
                  <form onSubmit={handleAddCategory} className="flex flex-col sm:flex-row gap-3">
                    <input
                      type="text"
                      required
                      placeholder="Nom de la catégorie (ex: Écran facial anti-arc)"
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                      className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm"
                    />
                    <div className="flex items-center gap-2">
                      <label className="text-xs text-slate-600 whitespace-nowrap">
                        Contrôle tous les :
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="60"
                        value={newCatFreq}
                        onChange={(e) => setNewCatFreq(e.target.value)}
                        className="w-20 border border-slate-300 rounded-lg px-3 py-2 text-sm"
                      />
                      <span className="text-xs text-slate-600">mois</span>
                    </div>
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 rounded-lg text-sm font-medium"
                    >
                      <Plus className="w-4 h-4" />
                      Ajouter
                    </button>
                  </form>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200">
                    <h2 className="font-bold text-slate-800">
                      Catégories existantes ({categories.length})
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Modifie ou supprime librement les familles d'équipements de Teepi Services.
                    </p>
                  </div>
                  <ul className="divide-y divide-slate-100">
                    {categories.map((cat) => {
                      const isEditing = editingCatId === cat.id;
                      const countEq = equipements.filter((e) => e.categorie_id === cat.id).length;

                      return (
                        <li
                          key={cat.id}
                          className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50"
                        >
                          {isEditing ? (
                            <div className="flex flex-1 flex-col sm:flex-row gap-2">
                              <input
                                type="text"
                                value={editCatName}
                                onChange={(e) => setEditCatName(e.target.value)}
                                className="flex-1 border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
                              />
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="number"
                                  min="1"
                                  max="60"
                                  value={editCatFreq}
                                  onChange={(e) => setEditCatFreq(e.target.value)}
                                  className="w-20 border border-slate-300 rounded-lg px-2 py-1.5 text-sm"
                                />
                                <span className="text-xs text-slate-500">mois</span>
                              </div>
                            </div>
                          ) : (
                            <div>
                              <p className="font-semibold text-slate-900">{cat.nom}</p>
                              <p className="text-xs text-slate-500">
                                Périodicité : {cat.frequence_mois} mois • {countEq} équipement(s)
                                enregistré(s)
                              </p>
                            </div>
                          )}

                          <div className="flex items-center gap-2 self-end sm:self-center">
                            {isEditing ? (
                              <>
                                <button
                                  onClick={() => handleUpdateCategory(cat.id)}
                                  className="inline-flex items-center gap-1 bg-emerald-600 text-white px-3 py-1.5 rounded-lg text-xs font-medium"
                                >
                                  <Save className="w-3.5 h-3.5" /> Enregistrer
                                </button>
                                <button
                                  onClick={() => setEditingCatId(null)}
                                  className="p-1.5 text-slate-500 hover:bg-slate-200 rounded-lg"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  onClick={() => startEditCategory(cat)}
                                  className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 border border-slate-200 bg-white px-2.5 py-1.5 rounded-lg text-xs font-medium"
                                >
                                  <Edit2 className="w-3.5 h-3.5" /> Modifier
                                </button>
                                <button
                                  onClick={() => handleDeleteCategory(cat.id, cat.nom)}
                                  className="inline-flex items-center gap-1 text-rose-600 hover:bg-rose-50 border border-rose-200 bg-white px-2.5 py-1.5 rounded-lg text-xs font-medium"
                                >
                                  <Trash2 className="w-3.5 h-3.5" /> Supprimer
                                </button>
                              </>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {controlTarget && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Contrôle EPI : {controlTarget.reference}
                </h3>
                <p className="text-xs text-slate-500">
                  {catMap[controlTarget.categorie_id]?.nom}{' '}
                  {controlTarget.detail_tension ? `(${controlTarget.detail_tension})` : ''}
                </p>
              </div>
              <button
                onClick={() => setControlTarget(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveControl} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Date du contrôle *
                </label>
                <input
                  type="date"
                  required
                  value={newControl.date_controle}
                  onChange={(e) =>
                    setNewControl({ ...newControl, date_controle: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nom du contrôleur *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ton prénom ou nom"
                  value={newControl.controleur}
                  onChange={(e) => setNewControl({ ...newControl, controleur: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Résultat de la vérification *
                </label>
                <select
                  value={newControl.resultat}
                  onChange={(e) => setNewControl({ ...newControl, resultat: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-medium"
                >
                  <option value="Conforme">Conforme (Maintien en service)</option>
                  <option value="Non conforme - Rebut">Non conforme — Mise au rebut</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Observation / Commentaire
                </label>
                <textarea
                  rows="2"
                  placeholder="Ex: Test gonflage OK, pile VAT remplacée, pas de coupure..."
                  value={newControl.commentaire}
                  onChange={(e) =>
                    setNewControl({ ...newControl, commentaire: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setControlTarget(null)}
                  className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg"
                >
                  Valider le contrôle
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}