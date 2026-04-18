import { useState, useMemo, useEffect } from 'react';
import { 
  LayoutDashboard, MapPin, TrendingUp, AlertTriangle, 
  Settings, Search, Bell, DollarSign, FileText, Shield, 
  X
} from 'lucide-react';
import { 
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell,
  LineChart, Line, CartesianGrid, PieChart, Pie
} from 'recharts';

import csv2023Url from '../enhanced_2023_with_zones.csv?url';
import csv2024Url from '../enhanced_2024_with_zones (1).csv?url';
import csv2025Url from '../enhanced_2025_with_zones.csv?url';

const ZONE_COLORS = {
  '0': '#22c55e',
  'I': '#84cc16',
  'IIa': '#eab308',
  'IIb': '#f97316',
  'III': '#ef4444'
};

const CATEGORY_COLORS = {
  "Résidentiel": "#3b82f6",
  "Commercial": "#8b5cf6",
  "Industriel": "#f97316"
};

const MONTHS = ['Jan', 'Fev', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Aou', 'Sep', 'Oct', 'Nov', 'Dec'];
const CSV_SOURCES = [
  { year: 2023, url: csv2023Url },
  { year: 2024, url: csv2024Url },
  { year: 2025, url: csv2025Url },
];
const MAP_APP_URL = 'https://aec-spark-team-map.netlify.app/';

const normalizeText = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

const parseCsv = (csvContent) => {
  const lines = csvContent.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length < 2) return [];

  const headers = lines[0].split(',').map((header) => header.trim());
  return lines.slice(1).map((line) => {
    const values = line.split(',');
    const row = {};
    headers.forEach((header, index) => {
      row[header] = (values[index] || '').trim();
    });
    return row;
  });
};

const parseNumber = (value) => {
  const num = Number.parseFloat(value);
  return Number.isFinite(num) ? num : 0;
};

const parseMonthFromDate = (dateStr) => {
  if (!dateStr) return null;
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return null;
  return date.getMonth();
};

const extractCommuneName = (rawCommuneName) => {
  if (!rawCommuneName) return '';
  return rawCommuneName.replace(/^\s*\d+\s*-\s*/, '').trim();
};

const inferCategory = (policyType) => {
  const normalized = normalizeText(policyType);
  if (normalized.includes('commerciale') || normalized.includes('commercial')) {
    return 'Commercial';
  }
  if (normalized.includes('industriel') || normalized.includes('industrielle')) {
    return 'Industriel';
  }
  return 'Résidentiel';
};

const formatPercentTrend = (current, previous) => {
  if (!previous) return '+0.0%';
  const delta = ((current - previous) / previous) * 100;
  const sign = delta >= 0 ? '+' : '';
  return `${sign}${delta.toFixed(1)}%`;
};

const buildDashboardData = (yearlyRows) => {
  const communeMap = new Map();
  const zoneTotals = { '0': 0, I: 0, IIa: 0, IIb: 0, III: 0 };
  const categoryTotals = { 'Résidentiel': 0, Commercial: 0, Industriel: 0 };
  const monthlyByYear = {
    2023: Array(12).fill(0),
    2024: Array(12).fill(0),
    2025: Array(12).fill(0),
  };

  let totalInsured = 0;
  let totalPremium = 0;
  let totalPolicies = 0;

  yearlyRows.forEach(({ year, rows }) => {
    rows.forEach((row) => {
      const name = extractCommuneName(row.COMMUNE_NAME);
      if (!name) return;

      const insuredCapital = parseNumber(row.INSURED_CAPITAL);
      const premium = parseNumber(row.NET_PREMIUM);
      const zone = row.zone && ZONE_COLORS[row.zone] ? row.zone : '0';
      const category = inferCategory(row.POLICY_TYPE);
      const wilaya = row.WILAYA_NAME?.trim() || 'Non renseignee';
      const monthIndex = parseMonthFromDate(row.START_DATE);

      const key = normalizeText(name);
      if (!communeMap.has(key)) {
        communeMap.set(key, {
          id: communeMap.size + 1,
          name,
          wilaya,
          sumInsured: 0,
          nbPolices: 0,
          premiumTotal: 0,
          zoneTotals: { '0': 0, I: 0, IIa: 0, IIb: 0, III: 0 },
          categoryTotals: { 'Résidentiel': 0, Commercial: 0, Industriel: 0 },
        });
      }

      const commune = communeMap.get(key);
      commune.sumInsured += insuredCapital;
      commune.nbPolices += 1;
      commune.premiumTotal += premium;
      commune.zoneTotals[zone] += insuredCapital;
      commune.categoryTotals[category] += 1;

      zoneTotals[zone] += insuredCapital;
      categoryTotals[category] += insuredCapital;
      totalInsured += insuredCapital;
      totalPremium += premium;
      totalPolicies += 1;

      if (monthIndex !== null && monthlyByYear[year]) {
        monthlyByYear[year][monthIndex] += insuredCapital;
      }
    });
  });

  const communes = Array.from(communeMap.values()).map((commune) => {
    const zoneRPA = Object.entries(commune.zoneTotals)
      .sort((a, b) => b[1] - a[1])[0][0];
    const categorie = Object.entries(commune.categoryTotals)
      .sort((a, b) => b[1] - a[1])[0][0];
    const indiceConcentration = totalInsured > 0 ? (commune.sumInsured / totalInsured) * 100 : 0;
    const mpl = commune.sumInsured * 0.4;
    const ratioExposition = commune.premiumTotal > 0 ? commune.sumInsured / commune.premiumTotal : 0;

    return {
      ...commune,
      zoneRPA,
      categorie,
      indiceConcentration,
      mpl,
      ratioExposition,
    };
  });

  const evolution = MONTHS.map((month, index) => ({
    month,
    2023: +(monthlyByYear[2023][index] / 1_000_000_000).toFixed(2),
    2024: +(monthlyByYear[2024][index] / 1_000_000_000).toFixed(2),
    2025: +(monthlyByYear[2025][index] / 1_000_000_000).toFixed(2),
  }));

  const yearTotal2023 = monthlyByYear[2023].reduce((acc, val) => acc + val, 0);
  const yearTotal2024 = monthlyByYear[2024].reduce((acc, val) => acc + val, 0);
  const yearTotal2025 = monthlyByYear[2025].reduce((acc, val) => acc + val, 0);
  const hotspotsCount = communes.filter((c) => c.indiceConcentration >= 1).length;

  return {
    communes,
    evolution,
    zoneTotals,
    categoryTotals,
    portfolio: {
      totalInsured,
      totalPremium,
      totalPolicies,
      hotspotsCount,
      capitalTrend: formatPercentTrend(yearTotal2025, yearTotal2024),
      policeTrend: formatPercentTrend(yearTotal2025, yearTotal2024),
      ratioTrend: formatPercentTrend(yearTotal2025, yearTotal2024),
      hotspotsTrend: `+${Math.max(hotspotsCount - Math.round(hotspotsCount * 0.8), 0)}`,
      mplTrend: formatPercentTrend(yearTotal2025 * 0.4, yearTotal2024 * 0.4),
    },
  };
};


export default function App() {
  const [activeTab, setActiveTab] = useState('Vue Générale');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCommune, setSelectedCommune] = useState(null);
  const [showDropdown, setShowDropdown] = useState(false);
  const [communesData, setCommunesData] = useState([]);
  const [evolutionData, setEvolutionData] = useState([]);
  const [zoneTotalsData, setZoneTotalsData] = useState({ '0': 0, I: 0, IIa: 0, IIb: 0, III: 0 });
  const [categoryTotalsData, setCategoryTotalsData] = useState({ 'Résidentiel': 0, Commercial: 0, Industriel: 0 });
  const [portfolioData, setPortfolioData] = useState(null);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [dataLoadError, setDataLoadError] = useState('');

  useEffect(() => {
    const loadCsvData = async () => {
      try {
        setIsLoadingData(true);
        setDataLoadError('');

        const yearlyRows = await Promise.all(
          CSV_SOURCES.map(async ({ year, url }) => {
            const response = await fetch(url);
            if (!response.ok) {
              throw new Error(`Impossible de charger le fichier ${year}`);
            }
            const csvText = await response.text();
            return { year, rows: parseCsv(csvText) };
          })
        );

        const dashboardData = buildDashboardData(yearlyRows);
        setCommunesData(dashboardData.communes);
        setEvolutionData(dashboardData.evolution);
        setZoneTotalsData(dashboardData.zoneTotals);
        setCategoryTotalsData(dashboardData.categoryTotals);
        setPortfolioData(dashboardData.portfolio);
      } catch (error) {
        setDataLoadError(error.message || 'Erreur de chargement des donnees CSV.');
      } finally {
        setIsLoadingData(false);
      }
    };

    loadCsvData();
  }, []);

  // Filter for search autocomplete
  const filteredCommunes = useMemo(() => {
    const normalizedQuery = normalizeText(searchQuery);
    if (!normalizedQuery) return [];

    return communesData.filter((commune) => {
      const normalizedName = normalizeText(commune.name);
      return normalizedName.includes(normalizedQuery);
    }).slice(0, 8);
  }, [searchQuery, communesData]);

  // Derived metrics based on selection
  const kpis = useMemo(() => {
    if (selectedCommune) {
      return {
        capital: (selectedCommune.sumInsured / 1000).toFixed(2) + " Mrd DA",
        capitalTrend: "+2.1%", capitalUp: true,
        police: selectedCommune.nbPolices.toLocaleString('fr-FR'),
        policeTrend: "+1.5%", policeUp: true,
        hotspots: selectedCommune.indiceConcentration > 1.5 ? "1 Commune" : "0",
        hotspotsTrend: "Stable", hotspotsUp: false,
        mpl: (selectedCommune.mpl / 1000).toFixed(2) + " Mrd DA",
        mplTrend: "-0.5%", mplUp: false,
        ratio: selectedCommune.ratioExposition.toFixed(2),
        ratioTrend: "+0.05", ratioUp: true,
      };
    }
    // Full portfolio default mock values
    const totalInsured = portfolioData?.totalInsured || 0;
    const totalPolicies = portfolioData?.totalPolicies || 0;
    const hotspotsCount = portfolioData?.hotspotsCount || 0;
    const totalMpl = totalInsured * 0.4;
    const totalRatio = (portfolioData?.totalPremium || 0) > 0 ? totalInsured / portfolioData.totalPremium : 0;

    return {
      capital: `${(totalInsured / 1_000_000_000).toFixed(2)} Mrd DA`,
      capitalTrend: portfolioData?.capitalTrend || '+0.0%',
      capitalUp: (portfolioData?.capitalTrend || '').startsWith('+'),
      police: totalPolicies.toLocaleString('fr-FR'),
      policeTrend: portfolioData?.policeTrend || '+0.0%',
      policeUp: (portfolioData?.policeTrend || '').startsWith('+'),
      hotspots: `${hotspotsCount} Communes`,
      hotspotsTrend: portfolioData?.hotspotsTrend || 'Stable',
      hotspotsUp: hotspotsCount > 0,
      mpl: `${(totalMpl / 1_000_000_000).toFixed(2)} Mrd DA`,
      mplTrend: portfolioData?.mplTrend || '+0.0%',
      mplUp: (portfolioData?.mplTrend || '').startsWith('+'),
      ratio: totalRatio.toFixed(2),
      ratioTrend: portfolioData?.ratioTrend || '+0.0%',
      ratioUp: (portfolioData?.ratioTrend || '').startsWith('+'),
    };
  }, [selectedCommune, portfolioData]);

  // Derived bar chart data
  const barChartData = useMemo(() => {
    if (selectedCommune) {
      return [
        { zone: 'Zone 0', value: selectedCommune.zoneRPA === '0' ? selectedCommune.sumInsured / 1000 : 0 },
        { zone: 'Zone I', value: selectedCommune.zoneRPA === 'I' ? selectedCommune.sumInsured / 1000 : 0 },
        { zone: 'Zone IIa', value: selectedCommune.zoneRPA === 'IIa' ? selectedCommune.sumInsured / 1000 : 0 },
        { zone: 'Zone IIb', value: selectedCommune.zoneRPA === 'IIb' ? selectedCommune.sumInsured / 1000 : 0 },
        { zone: 'Zone III', value: selectedCommune.zoneRPA === 'III' ? selectedCommune.sumInsured / 1000 : 0 },
      ];
    }
    return [
      { zone: 'Zone 0', value: zoneTotalsData['0'] / 1_000_000_000 },
      { zone: 'Zone I', value: zoneTotalsData.I / 1_000_000_000 },
      { zone: 'Zone IIa', value: zoneTotalsData.IIa / 1_000_000_000 },
      { zone: 'Zone IIb', value: zoneTotalsData.IIb / 1_000_000_000 },
      { zone: 'Zone III', value: zoneTotalsData.III / 1_000_000_000 },
    ];
  }, [selectedCommune, zoneTotalsData]);

  // Pie chart data
  const pieData = useMemo(() => {
    if (selectedCommune) {
      return [
        { name: 'Résidentiel', value: selectedCommune.categorie === 'Résidentiel' ? 100 : 0 },
        { name: 'Commercial', value: selectedCommune.categorie === 'Commercial' ? 100 : 0 },
        { name: 'Industriel', value: selectedCommune.categorie === 'Industriel' ? 100 : 0 },
      ].filter(d => d.value > 0);
    }
    const total = Object.values(categoryTotalsData).reduce((acc, val) => acc + val, 0);
    if (!total) return [];

    return [
      { name: 'Résidentiel', value: +((categoryTotalsData['Résidentiel'] / total) * 100).toFixed(1) },
      { name: 'Commercial', value: +((categoryTotalsData.Commercial / total) * 100).toFixed(1) },
      { name: 'Industriel', value: +((categoryTotalsData.Industriel / total) * 100).toFixed(1) },
    ];
  }, [selectedCommune, categoryTotalsData]);

  // Top 10 Hotspots
  const top10Communes = useMemo(() => {
    return [...communesData]
      .sort((a, b) => b.indiceConcentration - a.indiceConcentration)
      .slice(0, 10);
  }, [communesData]);

  const swotData = useMemo(() => {
    const totalInsured = portfolioData?.totalInsured || 0;
    const zoneHighRisk = (zoneTotalsData.IIb || 0) + (zoneTotalsData.III || 0);
    const highRiskShare = totalInsured > 0 ? (zoneHighRisk / totalInsured) * 100 : 0;
    const residentialShare = pieData.find((d) => d.name === 'Résidentiel')?.value || 0;
    const top10Share = top10Communes.reduce((acc, c) => acc + c.indiceConcentration, 0);

    if (selectedCommune) {
      return {
        strengths: [
          `Capital assuré significatif: ${(selectedCommune.sumInsured / 1_000_000).toFixed(1)} M DA.`,
          `Volume actif stable: ${selectedCommune.nbPolices.toLocaleString('fr-FR')} polices.`,
          `Profil dominant: ${selectedCommune.categorie}.`,
        ],
        weaknesses: [
          `Exposition élevée: ratio ${selectedCommune.ratioExposition.toFixed(2)}.`,
          `Concentration locale: ${selectedCommune.indiceConcentration.toFixed(2)}% du portefeuille.`,
          `Dépendance à la zone ${selectedCommune.zoneRPA}.`,
        ],
        opportunities: [
          'Rééquilibrer les contrats vers des zones RPA moins exposées.',
          'Renforcer la prévention technique sur les risques matériels.',
          'Ajuster la tarification en fonction de la sinistralité locale.',
        ],
        threats: [
          'Hausse potentielle du PML en cas d événement majeur.',
          'Volatilité du risque liée à la concentration géographique.',
          'Pression sur la marge en cas de sous-tarification persistante.',
        ],
      };
    }

    return {
      strengths: [
        `Portefeuille volumineux: ${(totalInsured / 1_000_000_000).toFixed(2)} Mrd DA assurés.`,
        `Base clients active: ${(portfolioData?.totalPolicies || 0).toLocaleString('fr-FR')} polices.`,
        `Mix résidentiel dominant (${residentialShare.toFixed(1)}%) généralement plus stable.`,
      ],
      weaknesses: [
        `Part élevée en zones IIb/III: ${highRiskShare.toFixed(1)}%.`,
        `Concentration Top 10 communes: ${top10Share.toFixed(1)}% du total.`,
        `Ratio d'exposition global à surveiller: ${kpis.ratio}.`,
      ],
      opportunities: [
        'Réallocation progressive vers zones 0/I/IIa pour lisser le risque.',
        'Programmes de mitigation sur les communes à concentration critique.',
        'Segmentation plus fine des garanties et franchises par zone RPA.',
      ],
      threats: [
        'Accumulation en zones sismiques pouvant amplifier les pertes.',
        'Inflation des coûts de reconstruction et hausse du MPL projeté.',
        'Risque de dépendance excessive à quelques pôles urbains.',
      ],
    };
  }, [selectedCommune, portfolioData, zoneTotalsData, pieData, top10Communes, kpis.ratio]);

  return (
    <div className="flex h-screen bg-slate-100 font-sans text-slate-800 overflow-hidden">
      {/* SIDEBAR */}
      <aside className="w-20 xl:w-60 bg-slate-900 flex flex-col transition-all duration-300 shadow-xl z-20 shrink-0">
        <div className="py-6 flex flex-col items-center border-b border-slate-700/50">
          <img src="/logo_gam.png" alt="GAM Assurances" className="w-10 xl:w-[140px] transition-all object-contain bg-white/5 rounded p-1 xl:p-0" />
        </div>
        
        <nav className="flex-1 py-6 px-3 flex flex-col gap-2">
          {[
            { icon: LayoutDashboard, label: 'Vue Générale' },
            { icon: MapPin, label: 'Carte des Cumuls' },
            { icon: TrendingUp, label: 'Évolution Temporelle' },
            { icon: AlertTriangle, label: 'Points Chauds' },
            { icon: Settings, label: 'Paramètres' },
          ].map((item) => (
            <button
              key={item.label}
              onClick={() => setActiveTab(item.label)}
              className={`flex items-center gap-3 px-3 py-3 rounded-xl transition-all duration-200 ${
                activeTab === item.label 
                  ? 'bg-white text-slate-900 shadow-md font-semibold' 
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              }`}
            >
              <item.icon size={22} className={activeTab === item.label ? "text-slate-800" : ""} />
              <span className="hidden xl:block whitespace-nowrap">{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-700/50">
          <div className="flex items-center gap-3 bg-slate-800/50 p-2 rounded-xl">
             <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center text-white font-bold shrink-0">
               GA
             </div>
             <div className="hidden xl:block overflow-hidden">
               <p className="text-sm font-semibold text-white truncate">GAM Assurances</p>
               <p className="text-xs text-slate-400">Admin</p>
             </div>
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden">
        {/* TOP BAR */}
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-6 shrink-0 z-10 shadow-sm relative">
          <h1 className="text-xl font-bold text-slate-800">{activeTab}</h1>
          
          {/* SEARCH COMPONENT */}
          <div className="relative z-50">
            <div className="relative flex items-center">
              <Search className="absolute left-3 text-slate-400" size={18} />
              <input 
                type="text"
                placeholder="Rechercher une commune (ex: Alger, Boumerdès...)"
                className="w-[380px] h-10 pl-10 pr-10 bg-slate-100 border-none rounded-full text-sm focus:ring-2 focus:ring-blue-500 transition-all outline-none"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setShowDropdown(true);
                }}
                onFocus={() => setShowDropdown(true)}
              />
              {(searchQuery || selectedCommune) && (
                <button 
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCommune(null);
                    setShowDropdown(false);
                  }}
                  className="absolute right-3 text-slate-400 hover:text-red-500 transition-colors"
                >
                  <X size={18} />
                </button>
              )}
            </div>

            {/* DROPDOWN */}
            {showDropdown && filteredCommunes.length > 0 && (
              <div className="absolute top-12 left-0 w-full bg-white rounded-xl shadow-xl border border-slate-100 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
                {filteredCommunes.map(c => (
                  <button
                    key={c.id}
                    className="w-full text-left px-4 py-3 hover:bg-slate-50 flex items-center justify-between border-b border-slate-50 last:border-0 transition-colors"
                    onClick={() => {
                      setSelectedCommune(c);
                      setSearchQuery(c.name);
                      setShowDropdown(false);
                    }}
                  >
                    <div>
                      <span className="font-semibold text-slate-800 block leading-tight">{c.name}</span>
                      <span className="text-xs text-slate-400">{c.wilaya}</span>
                    </div>
                    <span 
                      className="text-xs px-2 py-1 rounded-md font-medium text-white"
                      style={{ backgroundColor: ZONE_COLORS[c.zoneRPA] }}
                    >
                      Zone {c.zoneRPA}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-4">
            <button className="relative p-2 text-slate-400 hover:text-slate-600 transition-colors">
              <Bell size={22} />
              <span className="absolute top-1.5 right-1.5 w-4 h-4 bg-red-500 border-2 border-white rounded-full text-[9px] font-bold text-white flex items-center justify-center">3</span>
            </button>
            <div className="w-px h-6 bg-slate-200"></div>
            <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center text-white text-xs font-bold cursor-pointer hover:ring-2 hover:ring-blue-200 transition-all">
              GA
            </div>
          </div>
        </header>

        {/* SCROLLABLE DASHBOARD CONTENT */}
        <div className="flex-1 overflow-auto p-6">
          {isLoadingData && (
            <div className="mb-6 bg-slate-50 border border-slate-200 text-slate-600 px-4 py-3 rounded-xl text-sm font-medium">
              Chargement des donnees CSV 2023-2025 en cours...
            </div>
          )}

          {dataLoadError && (
            <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm font-medium">
              {dataLoadError}
            </div>
          )}

          {activeTab === 'Carte des Cumuls' ? (
            <div className="h-[calc(100vh-9rem)] min-h-[540px] bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <iframe
                src={MAP_APP_URL}
                title="Carte des Cumuls"
                className="w-full h-full border-0"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
          ) : (
            <>
          
          {selectedCommune && (
            <div className="mb-6 bg-blue-50 border border-blue-200 text-blue-800 px-4 py-3 rounded-xl flex items-center justify-between animate-in fade-in">
              <div className="flex items-center gap-2 font-medium">
                <MapPin size={18} />
                <span>Vue filtrée : {selectedCommune.name} ({selectedCommune.wilaya}) — Zone RPA : {selectedCommune.zoneRPA}</span>
              </div>
              <button 
                onClick={() => { setSelectedCommune(null); setSearchQuery(''); }}
                className="text-sm bg-white px-3 py-1 rounded-md shadow-sm border border-blue-200 hover:bg-blue-50 transition-colors"
              >
                Retirer le filtre
              </button>
            </div>
          )}

          {/* KPI ROW */}
          <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-6 mb-6">
            <KpiCard 
              icon={DollarSign} iconColor="text-blue-500" iconBg="bg-blue-100"
              label="Capital Total Exposé" value={kpis.capital} 
              trend={kpis.capitalTrend} isGood={kpis.capitalUp} 
            />
            <KpiCard 
              icon={FileText} iconColor="text-purple-500" iconBg="bg-purple-100"
              label="Nombre de Polices" value={kpis.police} 
              trend={kpis.policeTrend} isGood={kpis.policeUp} 
            />
            <KpiCard 
              icon={AlertTriangle} iconColor="text-red-500" iconBg="bg-red-100"
              label="Points Chauds Détectés" value={kpis.hotspots} 
              trend={kpis.hotspotsTrend} isGood={!kpis.hotspotsUp} // Less hotspots is good
            />
            <KpiCard 
              icon={Shield} iconColor="text-orange-500" iconBg="bg-orange-100"
              label="MPL Estimé" value={kpis.mpl} 
              trend={kpis.mplTrend} isGood={!kpis.mplUp} // Lower MPL is good
            />
            <KpiCard 
              icon={TrendingUp} iconColor="text-green-500" iconBg="bg-green-100"
              label="Ratio d'Exposition" value={kpis.ratio} 
              trend={kpis.ratioTrend} isGood={!kpis.ratioUp} // Lower ratio is good
            />
          </div>

          {/* MAIN GRID */}
          <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
            {/* LEFT COL (60%) */}
            <div className="xl:col-span-3 flex flex-col gap-6">
              
               {/* BAR CHART */}
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 flex flex-col h-[320px]">
                <h2 className="text-lg font-bold text-slate-800 mb-4">Cumul des Capitaux Assurés par Zone RPA</h2>
                <div className="flex-1 w-full min-h-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart layout="vertical" data={barChartData} margin={{ top: 0, right: 30, left: 10, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                      <XAxis type="number" hide />
                      <YAxis dataKey="zone" type="category" axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 13, fontWeight: 500}} width={70} />
                      <Tooltip 
                        cursor={{fill: '#f1f5f9'}}
                        contentStyle={{borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'}}
                        formatter={(value) => [`${value.toFixed(2)} Mrd DA`, "Capital"]}
                      />
                      <Bar dataKey="value" radius={[0, 6, 6, 0]} barSize={32}>
                        {barChartData.map((entry, index) => (
                           <Cell key={`cell-${index}`} fill={ZONE_COLORS[entry.zone.replace('Zone ', '')]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

               {/* LINE CHART */}
               <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 flex flex-col h-[320px]">
                <h2 className="text-lg font-bold text-slate-800 mb-4">Évolution du Portefeuille 2023–2025</h2>
                <div className="flex-1 w-full min-h-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={evolutionData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                      <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} dy={10} />
                      <YAxis axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} />
                      <Tooltip 
                        contentStyle={{borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'}}
                      />
                      <Line type="monotone" dataKey="2023" stroke="#3b82f6" strokeWidth={3} dot={{r: 4, strokeWidth: 2}} activeDot={{r: 6}} />
                      <Line type="monotone" dataKey="2024" stroke="#8b5cf6" strokeWidth={3} dot={{r: 4, strokeWidth: 2}} activeDot={{r: 6}} />
                      <Line type="monotone" dataKey="2025" stroke="#ef4444" strokeWidth={3} dot={{r: 4, strokeWidth: 2}} activeDot={{r: 6}} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex justify-center gap-6 mt-3">
                  <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-[#3b82f6]"></div><span className="text-sm font-medium text-slate-600">2023</span></div>
                  <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-[#8b5cf6]"></div><span className="text-sm font-medium text-slate-600">2024</span></div>
                  <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-[#ef4444]"></div><span className="text-sm font-medium text-slate-600">2025</span></div>
                </div>
              </div>

            </div>

            {/* RIGHT COL (40%) */}
            <div className="xl:col-span-2 flex flex-col gap-6">
              
              {/* PIE CHART */}
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 flex flex-col items-center h-[320px]">
                <h2 className="text-lg font-bold text-slate-800 mb-2 w-full">Répartition par Nature de Risque</h2>
                <div className="flex-1 w-full min-h-0 relative flex items-center justify-center">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieData}
                        cx="50%" cy="50%"
                        innerRadius={60} outerRadius={100}
                        paddingAngle={2}
                        dataKey="value"
                        stroke="none"
                      >
                        {pieData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={CATEGORY_COLORS[entry.name]} />
                        ))}
                      </Pie>
                      <Tooltip 
                         formatter={(value) => [`${value}%`, "Répartition"]}
                         contentStyle={{borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'}}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  {/* Center Text */}
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none flex-col">
                    <span className="text-2xl font-bold text-slate-800">
                       {!selectedCommune ? "100%" : pieData.length === 1 ? "100%" : ""}
                    </span>
                    <span className="text-xs text-slate-400 font-medium">
                       {!selectedCommune ? "Total" : pieData.length > 0 ? pieData[0].name : ""}
                    </span>
                  </div>
                </div>
                
                <div className="mt-2 flex w-full justify-between px-2 gap-2">
                   {!selectedCommune ? (
                     <>
                        <LegendItem color="#3b82f6" label="Résidentiel" value="68%" />
                        <LegendItem color="#8b5cf6" label="Commercial" value="22%" />
                        <LegendItem color="#f97316" label="Industriel" value="10%" />
                     </>
                   ) : (
                     pieData.map(d => (
                       <LegendItem key={d.name} color={CATEGORY_COLORS[d.name]} label={d.name} value="100%" />
                     ))
                   )}
                </div>
              </div>

               {/* HOTSPOTS LIST */}
               <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 flex flex-col flex-1 min-h-[320px]">
                <h2 className="text-lg font-bold text-slate-800 mb-4 flex items-center justify-between">
                  <span>Top 10 Communes</span>
                  <span className="text-xs font-medium text-slate-400 bg-slate-100 px-2 py-1 rounded">Indice de Concentration</span>
                </h2>
                
                <div className="flex-1 overflow-auto pr-2 space-y-4">
                  {top10Communes.map((commune, i) => {
                    const isSelected = selectedCommune?.id === commune.id;
                    const isCritical = commune.indiceConcentration > 1.5;
                    const isWarning = commune.indiceConcentration >= 1.0 && commune.indiceConcentration <= 1.5;
                    
                    const barColor = isCritical ? 'bg-red-500' : (isWarning ? 'bg-orange-500' : 'bg-green-500');
                    const textColor = isCritical ? 'text-red-600' : (isWarning ? 'text-orange-600' : 'text-green-600');
                    // max IC in mock is ~2.7
                    const widthPercent = Math.min((commune.indiceConcentration / 3.0) * 100, 100) + "%";

                    return (
                      <div 
                        key={commune.id} 
                        className={`flex flex-col gap-1 p-2 rounded-lg transition-colors ${isSelected ? 'bg-blue-50 ring-1 ring-blue-200' : 'hover:bg-slate-50'}`}
                      >
                         <div className="flex justify-between items-center">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-slate-400 w-4">{i + 1}.</span>
                              <span className="text-sm font-semibold text-slate-700">{commune.name}</span>
                              <span className="text-xs text-slate-400 hidden xl:inline">— {commune.wilaya}</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              {commune.indiceConcentration >= 1.0 && <AlertTriangle size={14} className="text-red-500" strokeWidth={3} />}
                              <span className={`text-sm font-bold ${textColor}`}>{commune.indiceConcentration.toFixed(2)}</span>
                            </div>
                         </div>
                         <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden mt-1 relative">
                            <div className={`absolute top-0 left-0 h-full ${barColor} rounded-full`} style={{ width: widthPercent }}></div>
                            {/* Critical threshold marker */}
                            <div className="absolute top-0 left-[50%] h-full w-px bg-slate-300"></div>
                         </div>
                      </div>
                    );
                  })}
                </div>
              </div>

            </div>
          </div>

          <div className="mt-6 bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
            <h2 className="text-lg font-bold text-slate-800 mb-4">Analyse SWOT</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              <SwotColumn title="Forces" accent="text-emerald-700" bg="bg-emerald-50" items={swotData.strengths} />
              <SwotColumn title="Faiblesses" accent="text-amber-700" bg="bg-amber-50" items={swotData.weaknesses} />
              <SwotColumn title="Opportunités" accent="text-blue-700" bg="bg-blue-50" items={swotData.opportunities} />
              <SwotColumn title="Menaces" accent="text-rose-700" bg="bg-rose-50" items={swotData.threats} />
            </div>
          </div>

            </>
          )}
        </div>
      </main>
    </div>
  );
}

// Subcomponents

function KpiCard(props) {
  const { icon: IconComponent, iconColor, iconBg, label, value, trend, isGood } = props;
  return (
    <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 hover:shadow-md transition-shadow group flex flex-col justify-between h-36">
      <div className="flex justify-between items-start">
        <div className={`p-3 rounded-xl ${iconBg} ${iconColor} transition-transform group-hover:scale-110`}>
          <IconComponent size={24} />
        </div>
        <div className={`flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-full ${
          isGood ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-600'
        }`}>
          {isGood ? '↑' : '↓'} {trend}
        </div>
      </div>
      <div>
        <h3 className="text-[28px] font-bold text-slate-800 leading-tight tracking-tight mt-2">{value}</h3>
        <p className="text-sm font-medium text-slate-500 mt-1">{label}</p>
      </div>
    </div>
  );
}

function LegendItem({ color, label, value }) {
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="flex items-center gap-1.5">
        <div className="w-3 h-3 rounded-full" style={{ backgroundColor: color }}></div>
        <span className="text-xs font-medium text-slate-500">{label}</span>
      </div>
      <span className="text-sm font-bold text-slate-800">{value}</span>
    </div>
  );
}

function SwotColumn({ title, items, accent, bg }) {
  return (
    <div className={`rounded-xl p-4 ${bg}`}>
      <h3 className={`text-sm font-bold uppercase tracking-wide mb-3 ${accent}`}>{title}</h3>
      <ul className="space-y-2">
        {items.map((item) => (
          <li key={item} className="text-sm text-slate-700 leading-relaxed">{item}</li>
        ))}
      </ul>
    </div>
  );
}
