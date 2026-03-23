/* global Zotero, Services, Cc, Ci */

var PLUGIN_ID;
var rootURI;

var _sectionInstances = {};
var _journalCache = {};

function _getIconHeader() {
	return rootURI + 'content/icons/icon-16.png';
}
function _getIconSidenav() {
	return rootURI + 'content/icons/icon-20.png';
}

async function startup({ id, version, resourceURI, rootURI: rURI }) {
	PLUGIN_ID = id;
	rootURI = rURI;
	
	Services.scriptloader.loadSubScript(rootURI + 'content/config.js');
	Services.scriptloader.loadSubScript(rootURI + 'content/auth.js');
	
	Zotero.EnterscholarJournal._rootURI = rootURI;
	Zotero.EnterscholarJournal._refreshAllSections = _refreshAllSections;
	
	await Promise.all([
		Zotero.initializationPromise,
		Zotero.unlockPromise,
		Zotero.uiReadyPromise,
	]);
	
	let win = Zotero.getMainWindow();
	if (win) {
		win.MozXULElement.insertFTLIfNeeded('enterscholar-journal.ftl');
	}
	
	await Zotero.PreferencePanes.register({
		pluginID: PLUGIN_ID,
		src: rootURI + 'content/preferences.xhtml',
		id: 'enterscholar-journal-preferences',
		scripts: [rootURI + 'content/preferences.js'],
		stylesheets: [rootURI + 'content/preferences.css'],
	});
	
	_registerJournalSection();
}

function onMainWindowLoad({ window: win }) {
	win.MozXULElement.insertFTLIfNeeded('enterscholar-journal.ftl');
	_injectCSS(win.document);
}
function onMainWindowUnload({ window: win }) {}

function shutdown() {
	if (Zotero.ItemPaneManager) {
		try { Zotero.ItemPaneManager.unregisterSection('enterscholar-journal'); }
		catch (e) {}
	}
	try {
		let win = Zotero.getMainWindow();
		if (win) {
			let el = win.document.querySelector('#esj-panel-style');
			if (el) el.remove();
		}
	}
	catch (e) {}
	_sectionInstances = {};
	_journalCache = {};
}

function install() {}
function uninstall() {}

// ── CSS ──

function _injectCSS(doc) {
	let existing = doc.querySelector('#esj-panel-style');
	if (existing) existing.remove();
	let link = doc.createElementNS('http://www.w3.org/1999/xhtml', 'link');
	link.id = 'esj-panel-style';
	link.rel = 'stylesheet';
	link.href = rootURI + 'content/panel.css?v=' + Date.now();
	doc.documentElement.appendChild(link);
}

// ── Refresh ──

function _refreshAllSections() {
	_journalCache = {};
	for (let uid of Object.keys(_sectionInstances)) {
		try { _sectionInstances[uid](); }
		catch (e) {}
	}
}

function _isLoggedIn() {
	try { return !!Zotero.EnterscholarJournal.Auth.userApiKey; }
	catch (e) { return false; }
}

// ── API ──

async function _queryJournalInfo(pubTitle) {
	if (!pubTitle) return null;
	if (_journalCache[pubTitle]) return _journalCache[pubTitle];
	
	let apiKey = Zotero.EnterscholarJournal.Auth.userApiKey;
	if (!apiKey) return null;
	
	let url = Zotero.EnterscholarJournal.Config.getJournalQueryURL();
	Zotero.debug('EnterscholarJournal: Querying ' + url + ' for "' + pubTitle + '"');
	
	let response = await Zotero.HTTP.request('POST', url, {
		headers: {
			'Content-Type': 'application/json',
			'User-Api-Key': apiKey,
			'User-Api-Client-Id': Zotero.EnterscholarJournal.Auth.clientId,
		},
		body: JSON.stringify({ name: pubTitle }),
		timeout: 15000,
	});
	
	let parsed = JSON.parse(response.responseText);
	let data = parsed.data || parsed;
	
	_journalCache[pubTitle] = data;
	return data;
}

// ── HTML builders ──

function _loginBarHTML() {
	return '<div class="esj-login-bar">'
		+ '<span class="esj-login-text">未登录恩特学术</span>'
		+ '<button id="esj-login-btn" class="esj-login-btn">登录</button>'
		+ '</div>';
}

function _hintHTML(text) {
	return '<div class="esj-hint">' + _esc(text) + '</div>';
}

function _loadingHTML() {
	return '<div class="esj-loading">查询中…</div>';
}

function _errorHTML(msg) {
	return '<div class="esj-error">' + _esc(msg) + '</div>';
}

function _noDataHTML() {
	return '<div class="esj-no-data">未查询到期刊信息</div>';
}

function _journalHTML(data) {
	let row = data?.rows?.[0];
	let u = row?.unified;
	if (!u) return _noDataHTML();
	
	let html = '';
	html += _headerHTML(u);
	html += _metricsHTML(u);
	html += _detailsHTML(u, row);
	return html;
}

function _headerHTML(u) {
	let name = u.canonical_name || '';
	let publisher = u.crossref_publisher || '';
	let issn = u.issn_l || '';
	let country = u.openalex_country || '';
	
	let h = '<div class="esj-journal-header">';
	h += '<div class="esj-journal-name">' + _esc(name) + '</div>';
	let tags = [];
	if (issn) tags.push('ISSN: ' + _esc(issn));
	if (country) tags.push(_esc(country));
	if (u.openalex_is_oa) tags.push('<span class="esj-tag esj-tag-oa">OA</span>');
	if (tags.length) h += '<div class="esj-journal-tags">' + tags.join(' &#xB7; ') + '</div>';
	if (publisher) h += '<div class="esj-journal-publisher">' + _esc(publisher) + '</div>';
	h += '</div>';
	return h;
}

function _metricsHTML(u) {
	let cards = [];
	if (u.jcr_impact_factor) cards.push(_metricCard('JCR IF', u.jcr_impact_factor, u.jcr_quartile, u.jcr_year));
	if (u.scimago_sjr) cards.push(_metricCard('SJR', u.scimago_sjr, u.scimago_best_quartile, u.scimago_year));
	if (u.openalex_h_index) cards.push(_metricCard('H-Index', u.openalex_h_index, null, null));
	if (u.openalex_2yr_mean_citedness) cards.push(_metricCard('2yr Cite', parseFloat(u.openalex_2yr_mean_citedness).toFixed(1), null, null));
	if (!cards.length) return '';
	return '<div class="esj-metrics"><div class="esj-metrics-grid">' + cards.join('') + '</div></div>';
}

function _metricCard(label, value, quartile, year) {
	let qBadge = '';
	if (quartile) {
		let qClass = 'esj-q-default';
		if (quartile === 'Q1') qClass = 'esj-q1';
		else if (quartile === 'Q2') qClass = 'esj-q2';
		else if (quartile === 'Q3') qClass = 'esj-q3';
		else if (quartile === 'Q4') qClass = 'esj-q4';
		qBadge = ' <span class="esj-quartile ' + qClass + '">' + _esc(quartile) + '</span>';
	}
	let yearStr = year ? ' <span class="esj-metric-year">' + year + '</span>' : '';
	return '<div class="esj-metric-card">'
		+ '<div class="esj-metric-value">' + _esc(String(value)) + qBadge + '</div>'
		+ '<div class="esj-metric-label">' + _esc(label) + yearStr + '</div>'
		+ '</div>';
}

function _detailsHTML(u, row) {
	let sections = [];
	sections.push(_sectionHTML('中科院分区 (FQB)', _fqbRows(u)));
	sections.push(_sectionHTML('JCR', _jcrRows(u)));
	sections.push(_sectionHTML('Scimago', _scimagoRows(u)));
	sections.push(_sectionHTML('OpenAlex', _openalexRows(u)));
	sections.push(_sectionHTML('审稿信息 (SciRev)', _scirevRows(u, row)));
	sections.push(_sectionHTML('DOAJ', _doajRows(u, row)));
	let out = sections.filter(s => s).join('');
	return out ? '<div class="esj-details">' + out + '</div>' : '';
}

function _sectionHTML(title, rows) {
	if (!rows || !rows.length) return '';
	let h = '<div class="esj-detail-section">';
	h += '<div class="esj-detail-title">' + _esc(title) + '</div>';
	for (let pair of rows) {
		h += '<div class="esj-detail-row">'
			+ '<span class="esj-detail-key">' + _esc(pair[0]) + '</span>'
			+ '<span class="esj-detail-val">' + _esc(String(pair[1])) + '</span>'
			+ '</div>';
	}
	h += '</div>';
	return h;
}

function _fqbRows(u) {
	let rows = [];
	if (u.fqb_year) rows.push(['年份', u.fqb_year]);
	if (u.fqb_major_category) rows.push(['大类学科', u.fqb_major_category]);
	if (u.fqb_major_quartile) rows.push(['大类分区', u.fqb_major_quartile]);
	if (u.fqb_top) rows.push(['Top 期刊', u.fqb_top]);
	for (let i = 1; i <= 6; i++) {
		let sub = u['fqb_subcategory_' + i];
		let subQ = u['fqb_subcategory_' + i + '_quartile'];
		if (sub) rows.push(['小类' + i, sub]);
		if (subQ) rows.push(['小类' + i + ' 分区', subQ]);
	}
	return rows;
}

function _jcrRows(u) {
	let rows = [];
	if (u.jcr_year) rows.push(['年份', u.jcr_year]);
	if (u.jcr_impact_factor) rows.push(['Impact Factor', u.jcr_impact_factor]);
	if (u.jcr_quartile) rows.push(['分区', u.jcr_quartile]);
	if (u.jcr_category) rows.push(['类别', u.jcr_category]);
	return rows;
}

function _scimagoRows(u) {
	let rows = [];
	if (u.scimago_year) rows.push(['年份', u.scimago_year]);
	if (u.scimago_sjr) rows.push(['SJR', u.scimago_sjr]);
	if (u.scimago_best_quartile) rows.push(['最佳分区', u.scimago_best_quartile]);
	if (u.scimago_h_index) rows.push(['H-Index', u.scimago_h_index]);
	if (u.scimago_country) rows.push(['国家', u.scimago_country]);
	return rows;
}

function _openalexRows(u) {
	let rows = [];
	if (u.openalex_type) rows.push(['类型', u.openalex_type]);
	if (u.openalex_country) rows.push(['国家', u.openalex_country]);
	if (u.openalex_works_count) rows.push(['论文数', u.openalex_works_count]);
	if (u.openalex_cited_by_count) rows.push(['被引次数', u.openalex_cited_by_count]);
	if (u.openalex_h_index) rows.push(['H-Index', u.openalex_h_index]);
	if (u.openalex_i10_index) rows.push(['i10-Index', u.openalex_i10_index]);
	if (u.openalex_2yr_mean_citedness) rows.push(['2年均引', u.openalex_2yr_mean_citedness]);
	if (u.openalex_is_oa) rows.push(['开放获取', '是']);
	return rows;
}

function _scirevRows(u, row) {
	let rows = [];
	if (u.scirev_first_review_months) rows.push(['首轮审稿', u.scirev_first_review_months + ' 个月']);
	if (u.scirev_total_handling_months) rows.push(['总处理时间', u.scirev_total_handling_months + ' 个月']);
	if (u.scirev_review_count) rows.push(['评价数', u.scirev_review_count]);
	let scirev = row?.sources?.scirev;
	if (scirev?.main?.report_difficulty) rows.push(['审稿难度', scirev.main.report_difficulty]);
	if (scirev?.main?.avg_review_rounds) rows.push(['平均轮次', scirev.main.avg_review_rounds]);
	if (scirev?.main?.avg_review_reports) rows.push(['平均报告数', scirev.main.avg_review_reports]);
	return rows;
}

function _doajRows(u, row) {
	let rows = [];
	if (u.doaj_is_in_doaj) rows.push(['收录于 DOAJ', '是']);
	if (u.doaj_publisher) rows.push(['出版商', u.doaj_publisher]);
	if (u.doaj_country) rows.push(['国家', u.doaj_country]);
	if (u.doaj_has_apc) rows.push(['有 APC 费用', '是']);
	let doaj = row?.sources?.doaj;
	if (doaj?.main?.publication_time_weeks) rows.push(['出版周期', doaj.main.publication_time_weeks + ' 周']);
	if (doaj?.main?.plagiarism_detection) rows.push(['查重检测', '是']);
	return rows;
}

function _esc(str) {
	if (!str) return '';
	return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ── Container helper ──

function _getContainer(body) {
	return body.querySelector('#esj-container');
}

function _setContent(body, html) {
	let c = _getContainer(body);
	if (c) c.innerHTML = html;
}

// ── Section registration ──

function _registerJournalSection() {
	if (!Zotero.ItemPaneManager) {
		Zotero.warn('[EnterscholarJournal] ItemPaneManager not available');
		return;
	}
	
	let result = Zotero.ItemPaneManager.registerSection({
		paneID: 'enterscholar-journal',
		pluginID: PLUGIN_ID,
		header: {
			l10nID: 'enterscholar-journal-section-header',
			icon: _getIconHeader(),
		},
		sidenav: {
			l10nID: 'enterscholar-journal-section-sidenav',
			icon: _getIconSidenav(),
		},
		bodyXHTML: '<description />',
		sectionButtons: [
			{
				type: 'settings',
				icon: 'chrome://zotero/skin/16/universal/options.svg',
				l10nID: 'enterscholar-journal-section-settings',
				onClick: () => {
					Zotero.getMainWindow().openDialog(
						'chrome://zotero/content/preferences/preferences.xhtml',
						'zotero-prefs',
						'chrome,titlebar,toolbar,centerscreen',
						{ pane: 'enterscholar-journal-preferences' }
					);
				},
			},
		],
		
		onInit: ({ body, refresh }) => {
			let paneUID = Zotero.Utilities.randomString(8);
			body.dataset.paneUid = paneUID;
			_sectionInstances[paneUID] = refresh;
			
			let doc = body.ownerDocument;
			_injectCSS(doc);
			
			let container = doc.createElementNS('http://www.w3.org/1999/xhtml', 'div');
			container.id = 'esj-container';
			container.className = 'esj-panel';
			body.appendChild(container);
			
			container.addEventListener('click', async (e) => {
				let btn = e.target.closest ? e.target.closest('#esj-login-btn') : null;
				if (!btn && e.target.id === 'esj-login-btn') btn = e.target;
				if (!btn) return;
				
				btn.disabled = true;
				btn.textContent = '登录中…';
				try {
					await Zotero.EnterscholarJournal.Auth.login();
					_refreshAllSections();
				}
				catch (err) {
					Zotero.logError('[EnterscholarJournal] login error: ' + err);
				}
				finally {
					btn.disabled = false;
					btn.textContent = '登录';
				}
			});
		},
		
		onDestroy: ({ body }) => {
			let paneUID = body.dataset.paneUid;
			if (paneUID) delete _sectionInstances[paneUID];
		},
		
		onItemChange: ({ body, item, setEnabled }) => {
			setEnabled(true);
			return true;
		},
		
		onRender: ({ body, item }) => {
			let loggedIn = _isLoggedIn();
			let pubTitle = '';
			try { pubTitle = item.getField('publicationTitle', false, true) || ''; }
			catch (e) {}
			
			body.dataset.pubTitle = pubTitle;
			
			if (!loggedIn) {
				_setContent(body, _loginBarHTML());
				return;
			}
			if (!pubTitle) {
				_setContent(body, _hintHTML('请选择包含出版物信息的条目'));
				return;
			}
			_setContent(body, _loadingHTML());
		},
		
		onAsyncRender: async ({ body, item }) => {
			let loggedIn = _isLoggedIn();
			if (!loggedIn) return;
			
			let pubTitle = '';
			try { pubTitle = item.getField('publicationTitle', false, true) || ''; }
			catch (e) {}
			if (!pubTitle) return;
			
			try {
				let data = await _queryJournalInfo(pubTitle);
				if (data) {
					_setContent(body, _journalHTML(data));
				}
				else {
					_setContent(body, _noDataHTML());
				}
			}
			catch (e) {
				Zotero.logError(e);
				let errMsg = e.message || '查询失败';
				if (e.status === 401 || e.status === 403) {
					errMsg = '登录已过期，请重新登录';
				}
				_setContent(body, _errorHTML(errMsg));
			}
		},
	});
	
	if (result) {
		try { Zotero.Prefs.set('panes.' + result + '.open', true); }
		catch (e) {}
	}
}
