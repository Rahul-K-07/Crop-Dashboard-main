// DashboardState: manages global state and triggers chart updates
class DashboardState {
    constructor() {
        this.selectedPlants = [];
        this.filters = {
            root: [],
            type: [],
            growth_form: [],
            stress_tolerance: [],
            vegetable: [],
            usage: []
        };
        this.currentTab = 'explore';
        this.chartsLoaded = {}; // Cache for loaded charts
    }

    updateSelectedPlants(plants) {
        this.selectedPlants = plants;
        this.refreshAllCharts();
    }

    setCurrentTab(tab) {
        this.currentTab = tab;
        // Only refresh if tab is visible
        if (document.getElementById(tab + 'Tab')?.classList.contains('active')) {
            this.refreshAllCharts();
        }
    }

    refreshAllCharts() {
        if (this.currentTab === 'explore') {
            loadRootTypeChart(this.selectedPlants, this.filters);
            loadSunburstChart(this.selectedPlants, this.filters);
        } else if (this.currentTab === 'stress') {
            loadStressBarChart(this.selectedPlants, this.filters);
            loadAdaptationCards(this.selectedPlants, this.filters);
        } else if (this.currentTab === 'compare') {
            loadComparisonTable(this.selectedPlants);
            loadRadarChart(this.selectedPlants);
        }
    }
}

const dashboard = new DashboardState();

// UIManager: handles tab switching, advanced analytics, and UI events
class UIManager {
    constructor() {
        this.initTabs();
        this.initAdvanced();
        this.initLandingActions();
    }

    initTabs() {
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', e => {
                document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                const tab = btn.dataset.tab;
                document.querySelectorAll('.tab-panel').forEach(panel => panel.classList.remove('active'));
                const targetPanel = document.getElementById(tab + 'Tab');
                if (targetPanel) {
                    targetPanel.classList.add('active');
                    dashboard.setCurrentTab(tab);
                }
            });
        });
    }

    initAdvanced() {
        const advBtn = document.getElementById('showAdvanced');
        if (advBtn) {
            advBtn.addEventListener('click', () => {
                const wrap = document.getElementById('advancedAnalytics');
                if (wrap) {
                    wrap.style.display = wrap.style.display === 'none' ? 'block' : 'none';
                    if (wrap.style.display === 'block') {
                        // Delay rendering until after layout is updated
                        setTimeout(() => {
                            loadClusterChart();
                            loadNetworkChart();
                            loadVegetableChart();
                        }, 50);
                    }
                }
            });
        }
    }

    initLandingActions() {
        document.querySelectorAll('.action-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.getElementById('landingPage').style.display = 'none';
                document.getElementById('mainDashboard').style.display = 'flex';
            });
        });
        // Simple main search: add first match to comparison on Enter
        const input = document.getElementById('mainSearch');
        if (input) {
            input.addEventListener('keydown', async (e) => {
                if (e.key === 'Enter') {
                    const q = input.value.trim();
                    if (!q) return;
                    try {
                        const res = await fetch('/api/plant-search?q=' + encodeURIComponent(q));
                        const items = await res.json();
                        if (items.length) {
                            const name = items[0].name;
                            const compare = $('#compareSelect');
                            if (compare.length) {
                                if (!compare.find(`option[value="${name}"]`).length) {
                                    const newOption = new Option(name, name, true, true);
                                    compare.append(newOption).trigger('change');
                                } else {
                                    const values = compare.val() || [];
                                    if (!values.includes(name)) {
                                        compare.val(values.concat(name)).trigger('change');
                                    }
                                }
                            }
                            document.getElementById('landingPage').style.display = 'none';
                            document.getElementById('mainDashboard').style.display = 'flex';
                        }
                    } catch (err) {
                        console.error('Search error:', err);
                    }
                }
            });
        }
    }
}

// PlantSelector: handles plant search and selection
class PlantSelector {
    constructor() {
        this.selected = [];
        this.plants = [];
        this.init();
    }

    async init() {
        try {
            const res = await fetch('/api/plant-list');
            this.plants = await res.json();
            // Populate compare select with Select2
            const compare = $('#compareSelect');
            if (compare.length) {
                compare.select2({
                    placeholder: 'Select plants to compare',
                    width: '100%',
                    data: this.plants.map(p => ({ id: p.name, text: p.name }))
                });
                compare.on('change', (e) => {
                    const values = compare.val() || [];
                    this.selected = values;
                    dashboard.updateSelectedPlants(values);
                });
            }
        } catch (err) {
            console.error('Failed to load plant list:', err);
        }
    }

    selectPlant(name) {
        if (!this.selected.includes(name)) {
            this.selected.push(name);
            dashboard.updateSelectedPlants(this.selected);
        }
    }

    removePlant(name) {
        this.selected = this.selected.filter(p => p !== name);
        dashboard.updateSelectedPlants(this.selected);
    }
}

// LoadingManager: handles the loading overlay
class LoadingManager {
    static show() {
        const overlay = document.getElementById('loadingOverlay');
        if (overlay) overlay.style.display = 'flex';
    }
    static hide() {
        const overlay = document.getElementById('loadingOverlay');
        if (overlay) overlay.style.display = 'none';
    }
}

// Chart loading functions with error handling and caching
function buildQuery(selectedPlants, filters) {
    const params = new URLSearchParams();
    (selectedPlants || []).forEach(p => params.append('plants[]', p));
    (filters.root || []).forEach(v => params.append('root[]', v));
    (filters.type || []).forEach(v => params.append('type[]', v));
    (filters.growth_form || []).forEach(v => params.append('growth_form[]', v));
    (filters.stress_tolerance || []).forEach(v => params.append('stress_tolerance[]', v));
    (filters.vegetable || []).forEach(v => params.append('vegetable[]', v));
    (filters.usage || []).forEach(v => params.append('usage[]', v));
    return params;
}

async function loadRootTypeChart(selectedPlants, filters) {
    const chartEl = document.getElementById('rootTypeChart');
    if (!chartEl) return;
    
    try {
        LoadingManager.show();
        const params = buildQuery(selectedPlants, filters);
        const res = await fetch('/api/traits?' + params.toString());
        const data = await res.json();
        Plotly.newPlot('rootTypeChart', [{
            x: Object.keys(data.root_counts),
            y: Object.values(data.root_counts),
            type: 'bar'
        }], {title: 'Plants per Root'});
    } catch (err) {
        console.error('Error loading root type chart:', err);
        chartEl.innerHTML = '<p style="color:red">Error loading chart</p>';
    } finally {
        LoadingManager.hide();
    }
}

async function loadSunburstChart(selectedPlants, filters) {
    const chartEl = document.getElementById('sunburstChart');
    if (!chartEl) return;
    
    try {
        const params = buildQuery(selectedPlants, filters);
        const res = await fetch('/api/sunburst?' + params.toString());
        const data = await res.json();
        const trace = [{
            type: 'sunburst',
            labels: data.labels,
            parents: data.parents,
            values: data.values,
            branchvalues: 'total'
        }];
        Plotly.newPlot('sunburstChart', trace, {title: 'Growth → Leaf Traits → Plants'});
    } catch (err) {
        console.error('Error loading sunburst chart:', err);
        if (chartEl) chartEl.innerHTML = '<p style="color:red">Error loading chart</p>';
    }
}

async function loadStressBarChart(selectedPlants, filters) {
    const chartEl = document.getElementById('stressBarChart');
    if (!chartEl) return;
    
    try {
        const params = buildQuery(selectedPlants, filters);
        const res = await fetch('/api/stress?' + params.toString());
        const data = await res.json();
        Plotly.newPlot('stressBarChart', [{
            x: Object.keys(data.stress_counts),
            y: Object.values(data.stress_counts),
            type: 'bar'
        }], {title: 'Stress Tolerance'});
    } catch (err) {
        console.error('Error loading stress chart:', err);
        if (chartEl) chartEl.innerHTML = '<p style="color:red">Error loading chart</p>';
    }
}

async function loadAdaptationCards(selectedPlants, filters) {
    const container = document.getElementById('adaptationCards');
    if (!container) return;
    
    try {
        const params = buildQuery(selectedPlants, filters);
        const res = await fetch('/api/adaptations?' + params.toString());
        const data = await res.json();
        container.innerHTML = '';
        data.items.forEach(item => {
            const card = document.createElement('div');
            card.className = 'card';
            card.innerHTML = `
                <div class="card-header">
                    <span>${item.plant}</span>
                    ${item.vegetable === 'Yes' ? '<span class="badge">🥕</span>' : ''}
                </div>
                <div class="card-body">${item.adaptations}</div>
            `;
            container.appendChild(card);
        });
    } catch (err) {
        console.error('Error loading adaptation cards:', err);
        container.innerHTML = '<p style="color:red">Error loading data</p>';
    }
}

async function loadComparisonTable(selectedPlants) {
    const container = document.getElementById('comparisonTable');
    if (!container) return;
    
    try {
        const params = buildQuery(selectedPlants, {});
        const res = await fetch('/api/compare?' + params.toString());
        const data = await res.json();
        if (!data.plants.length) {
            container.innerHTML = '<em>Select plants to compare.</em>';
            return;
        }
        let html = '<table class="table"><thead><tr><th>Trait</th>' + data.plants.map(p => `<th>${p}</th>`).join('') + '</tr></thead><tbody>';
        data.traits.forEach(tr => {
            html += `<tr><td>${tr}</td>` + data.plants.map(p => `<td>${data.values[p][tr] || ''}</td>`).join('') + '</tr>';
        });
        html += '</tbody></table>';
        container.innerHTML = html;
    } catch (err) {
        console.error('Error loading comparison table:', err);
        container.innerHTML = '<p style="color:red">Error loading data</p>';
    }
}

async function loadRadarChart(selectedPlants) {
    const chartEl = document.getElementById('radarChart');
    if (!chartEl) return;
    
    try {
        const params = buildQuery(selectedPlants, {});
        const res = await fetch('/api/radar?' + params.toString());
        const data = await res.json();
        if (!data.series.length) {
            Plotly.purge('radarChart');
            return;
        }
        const traces = data.series.map(s => ({
            type: 'scatterpolar',
            r: s.values.concat(s.values[0]),
            theta: data.categories.concat(data.categories[0]),
            fill: 'toself',
            name: s.name
        }));
        Plotly.newPlot('radarChart', traces, {
            polar: {radialaxis: {visible: true, range: [0, 1]}},
            showlegend: true,
            title: 'Trait Profile'
        });
    } catch (err) {
        console.error('Error loading radar chart:', err);
        if (chartEl) chartEl.innerHTML = '<p style="color:red">Error loading chart</p>';
    }
}

async function loadClusterChart() {
    const chartEl = document.getElementById('clusterChart');
    if (!chartEl) return;
    
    try {
        const res = await fetch('/api/clusters');
        const data = await res.json();
        const clusters = {};
        data.points.forEach(p => {
            clusters[p.Cluster] = clusters[p.Cluster] || {x: [], y: [], text: [], name: `Cluster ${p.Cluster}`};
            clusters[p.Cluster].x.push(p.PCA1);
            clusters[p.Cluster].y.push(p.PCA2);
            clusters[p.Cluster].text.push(p.Plant);
        });
        const traces = Object.values(clusters).map(c => ({...c, mode: 'markers', type: 'scatter'}));
        Plotly.newPlot('clusterChart', traces, {title: 'PCA Clusters'});
    } catch (err) {
        console.error('Error loading cluster chart:', err);
        if (chartEl) chartEl.innerHTML = '<p style="color:red">Error loading chart</p>';
    }
}

async function loadNetworkChart() {
    const chartEl = document.getElementById('networkChart');
    if (!chartEl) return;
    
    try {
        const res = await fetch('/api/network');
        const data = await res.json();
        // Simple fallback: list counts by group
        const counts = data.nodes.reduce((acc, n) => {
            acc[n.group] = (acc[n.group] || 0) + 1;
            return acc;
        }, {});
        Plotly.newPlot('networkChart', [{
            type: 'bar',
            x: Object.keys(counts),
            y: Object.values(counts)
        }], {title: 'Network Node Counts (simple view)'});
    } catch (err) {
        console.error('Error loading network chart:', err);
        if (chartEl) chartEl.innerHTML = '<p style="color:red">Error loading chart</p>';
    }
}

async function loadVegetableChart() {
    const chartEl = document.getElementById('vegetableChart');
    if (!chartEl) return;
    
    try {
        const res = await fetch('/api/vegetables');
        const data = await res.json();
        Plotly.newPlot('vegetableChart', [{
            type: 'pie',
            labels: Object.keys(data.veg_counts),
            values: Object.values(data.veg_counts)
        }], {title: 'Vegetable vs Non-Vegetable'});
    } catch (err) {
        console.error('Error loading vegetable chart:', err);
        if (chartEl) chartEl.innerHTML = '<p style="color:red">Error loading chart</p>';
    }
}

// Optional charts toggles
document.addEventListener('click', async (e) => {
    const btn = e.target.closest('.toggle-btn');
    if (!btn) return;
    const toggle = btn.getAttribute('data-toggle');
    if (toggle === 'wordcloud') {
        const el = document.getElementById('wordCloudChart');
        if (!el) return;
        const nowVisible = el.style.display === 'none';
        el.style.display = nowVisible ? 'block' : 'none';
        if (nowVisible) {
            setTimeout(async () => {
                await loadWordCloud(dashboard.selectedPlants, dashboard.filters);
            }, 50);
        }
    } else if (toggle === 'sankey') {
        const el = document.getElementById('sankeyChart');
        if (!el) return;
        const nowVisible = el.style.display === 'none';
        el.style.display = nowVisible ? 'block' : 'none';
        if (nowVisible) {
            setTimeout(async () => {
                await loadSankey(dashboard.selectedPlants, dashboard.filters);
            }, 50);
        }
    }
});

async function loadWordCloud(selectedPlants, filters) {
    const chartEl = document.getElementById('wordCloudChart');
    if (!chartEl) return;
    
    try {
        const params = buildQuery(selectedPlants, filters);
        const res = await fetch('/api/wordcloud?' + params.toString());
        const data = await res.json();
        Plotly.newPlot('wordCloudChart', [{
            type: 'bar',
            x: data.terms,
            y: data.counts
        }], {title: 'Adaptations Term Frequencies'});
    } catch (err) {
        console.error('Error loading word cloud:', err);
        if (chartEl) chartEl.innerHTML = '<p style="color:red">Error loading chart</p>';
    }
}

async function loadSankey(selectedPlants, filters) {
    const chartEl = document.getElementById('sankeyChart');
    if (!chartEl) return;
    
    try {
        const params = buildQuery(selectedPlants, filters);
        const res = await fetch('/api/sankey?' + params.toString());
        const data = await res.json();
        if (!data.nodes || !data.nodes.length || !data.links || !data.links.source || !data.links.source.length) {
            chartEl.innerHTML = '<em>No Sankey data available for current filters.</em>';
            return;
        }
        const trace = {
            type: 'sankey',
            node: { label: data.nodes, pad: 12, thickness: 12 },
            link: data.links,
            domain: { x: [0, 1], y: [0, 1] }
        };
        Plotly.newPlot('sankeyChart', [trace], {
            title: 'Stress → Adaptations → Plants',
            margin: {l: 10, r: 10, t: 40, b: 10}
        });
    } catch (err) {
        console.error('Error loading sankey chart:', err);
        if (chartEl) chartEl.innerHTML = '<p style="color:red">Error loading chart</p>';
    }
}

// Similarity suggestions
async function updateSimilarSuggestions() {
    const container = document.getElementById('similarPlants');
    if (!container) return;
    
    if (!dashboard.selectedPlants.length) {
        container.innerHTML = '';
        return;
    }
    
    try {
        const last = dashboard.selectedPlants[dashboard.selectedPlants.length - 1];
        const res = await fetch('/api/similar?plant=' + encodeURIComponent(last));
        const data = await res.json();
        container.innerHTML = '<strong>Similar to ' + last + ':</strong> ' +
            data.similar.map(name => `<a href="#" data-plant="${name}" class="similar-item">${name}</a>`).join(', ');
    } catch (err) {
        console.error('Error loading similar plants:', err);
    }
}

document.addEventListener('click', (e) => {
    const link = e.target.closest('.similar-item');
    if (!link) return;
    e.preventDefault();
    const name = link.getAttribute('data-plant');
    const compare = $('#compareSelect');
    if (compare.length) {
        if (!compare.find(`option[value="${name}"]`).length) {
            const newOption = new Option(name, name, true, true);
            compare.append(newOption).trigger('change');
        } else {
            const values = compare.val() || [];
            if (!values.includes(name)) {
                compare.val(values.concat(name)).trigger('change');
            }
        }
    }
});

// Refresh similarity list whenever selection changes
const _origUpdateSelectedPlants = dashboard.updateSelectedPlants.bind(dashboard);
dashboard.updateSelectedPlants = (plants) => {
    _origUpdateSelectedPlants(plants);
    updateSimilarSuggestions();
};

// Responsive: resize charts on window resize
window.addEventListener('resize', () => {
    ['rootTypeChart', 'sunburstChart', 'stressBarChart', 'sankeyChart', 'radarChart', 'clusterChart', 'networkChart', 'vegetableChart', 'wordCloudChart']
        .forEach(id => {
            const el = document.getElementById(id);
            if (el) {
                try {
                    Plotly.Plots.resize(el);
                } catch (e) {
                    // Ignore resize errors
                }
            }
        });
});

// Filters
class FiltersManager {
    constructor() {
        this.init();
    }
    
    async init() {
        try {
            const res = await fetch('/api/filter-options');
            const data = await res.json();
            this.applySelect('#filterRoot', data.roots);
            this.applySelect('#filterType', data.types);
            this.applySelect('#filterGrowth', data.growth_forms);
            this.applySelect('#filterStress', data.stress_tolerances);
            this.applySelect('#filterVegetable', ['Yes', 'No']);
            this.applySelect('#filterUsage', data.usage);
        } catch (err) {
            console.error('Failed to load filter options:', err);
        }
    }
    
    applySelect(selector, items) {
        const el = $(selector);
        if (!el.length) return;
        const options = (items || []).map(v => ({ id: v, text: v }));
        el.select2({
            placeholder: 'Any',
            width: '100%',
            data: options
        });
        el.on('change', () => {
            dashboard.filters = {
                root: $('#filterRoot').val() || [],
                type: $('#filterType').val() || [],
                growth_form: $('#filterGrowth').val() || [],
                stress_tolerance: $('#filterStress').val() || [],
                vegetable: $('#filterVegetable').val() || [],
                usage: $('#filterUsage').val() || []
            };
            dashboard.refreshAllCharts();
        });
    }
}

// Initialize everything on DOMContentLoaded with optimized loading
document.addEventListener('DOMContentLoaded', () => {
    LoadingManager.show();
    
    // Initialize managers
    new UIManager();
    new PlantSelector();
    new FiltersManager();
    
    // Load initial charts only for active tab (lazy loading)
    setTimeout(() => {
        dashboard.refreshAllCharts();
        LoadingManager.hide();
    }, 300); // Reduced delay for faster initial load
});
