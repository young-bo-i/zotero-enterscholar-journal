/* global Zotero, XULElementBase, MozXULElement, customElements, Cc, Ci */

(function () {
	"use strict";
	
	class EnterscholarJournalPanel extends XULElementBase {
		_initialized = false;
		
		connectedCallback() {
			try {
				Zotero.UIProperties.registerRoot(this);
			}
			catch (e) {}
			super.connectedCallback();
		}
		
		get content() {
			let base = Zotero.EnterscholarJournal?._rootURI || '';
			return MozXULElement.parseXULToFragment(`
				<linkset>
					<html:link rel="stylesheet" href="${base}content/panel.css" />
				</linkset>
				<vbox class="esj-panel">
					<html:div id="esj-login-bar" class="esj-login-bar" hidden="true">
						<html:span class="esj-login-text">未登录恩特学术</html:span>
						<html:button id="esj-login-btn" class="esj-login-btn">登录</html:button>
					</html:div>
					<html:div id="esj-hint" class="esj-hint">
						请选择包含出版物信息的条目
					</html:div>
					<html:div id="esj-loading" class="esj-loading" hidden="true">查询中…</html:div>
					<html:div id="esj-error" class="esj-error" hidden="true"></html:div>
					<html:div id="esj-content" hidden="true">
						<html:div id="esj-journal-header" class="esj-journal-header"></html:div>
						<html:div id="esj-metrics" class="esj-metrics"></html:div>
						<html:div id="esj-details" class="esj-details"></html:div>
					</html:div>
				</vbox>
			`);
		}
		
		init() {
			let loginBtn = this.querySelector('#esj-login-btn');
			if (loginBtn) {
				loginBtn.addEventListener('click', () => this._doLogin());
			}
			this._initialized = true;
		}
		
		destroy() {
			this._initialized = false;
		}
		
		async _doLogin() {
			let loginBtn = this.querySelector('#esj-login-btn');
			if (loginBtn) {
				loginBtn.disabled = true;
				loginBtn.textContent = '登录中…';
			}
			try {
				await Zotero.EnterscholarJournal.Auth.login();
				try { Zotero.EnterscholarJournal._refreshAllSections(); } catch (e) {}
			}
			catch (e) {
				Zotero.logError('[EnterscholarJournal] login error: ' + e);
			}
			finally {
				if (loginBtn) {
					loginBtn.disabled = false;
					loginBtn.textContent = '登录';
				}
			}
		}
		
		_hideAll() {
			let ids = ['esj-login-bar', 'esj-hint', 'esj-loading', 'esj-error', 'esj-content'];
			for (let id of ids) {
				let el = this.querySelector('#' + id);
				if (el) el.hidden = true;
			}
		}
		
		render(state) {
			if (!this._initialized || !state) return;
			
			this._hideAll();
			
			if (!state.loggedIn) {
				let loginBar = this.querySelector('#esj-login-bar');
				if (loginBar) loginBar.hidden = false;
				return;
			}
			
			if (!state.pubTitle) {
				let hint = this.querySelector('#esj-hint');
				if (hint) { hint.hidden = false; hint.textContent = '请选择包含出版物信息的条目'; }
				return;
			}
			
			if (state.loading) {
				let loading = this.querySelector('#esj-loading');
				if (loading) loading.hidden = false;
				return;
			}
			
			if (state.error) {
				let error = this.querySelector('#esj-error');
				if (error) { error.hidden = false; error.textContent = state.error; }
				return;
			}
			
			if (state.data) {
				let content = this.querySelector('#esj-content');
				if (content) content.hidden = false;
				this._renderJournalData(state.data, state.pubTitle);
			}
			else {
				let hint = this.querySelector('#esj-hint');
				if (hint) { hint.hidden = false; hint.textContent = '请选择包含出版物信息的条目'; }
			}
		}
		
		_renderJournalData(data, pubTitle) {
			let row = data?.rows?.[0];
			let u = row?.unified;
			
			if (!u) {
				let content = this.querySelector('#esj-content');
				if (content) {
					content.hidden = false;
					content.innerHTML = '<div class="esj-no-data">未查询到期刊信息</div>';
				}
				return;
			}
			
			this._renderHeader(u);
			this._renderMetrics(u, row);
			this._renderDetails(u, row);
		}
		
		_renderHeader(u) {
			let el = this.querySelector('#esj-journal-header');
			if (!el) return;
			el.innerHTML = '';
			
			let name = u.canonical_name || '';
			let publisher = u.crossref_publisher || '';
			let issn = u.issn_l || '';
			let country = u.openalex_country || '';
			let isOA = u.openalex_is_oa ? 'Yes' : 'No';
			
			let html = `<div class="esj-journal-name">${this._esc(name)}</div>`;
			let tags = [];
			if (issn) tags.push(`ISSN: ${this._esc(issn)}`);
			if (country) tags.push(this._esc(country));
			if (u.openalex_is_oa) tags.push('<span class="esj-tag esj-tag-oa">OA</span>');
			if (tags.length) html += `<div class="esj-journal-tags">${tags.join(' · ')}</div>`;
			if (publisher) html += `<div class="esj-journal-publisher">${this._esc(publisher)}</div>`;
			
			el.innerHTML = html;
		}
		
		_renderMetrics(u, row) {
			let el = this.querySelector('#esj-metrics');
			if (!el) return;
			el.innerHTML = '';
			
			let cards = [];
			
			if (u.jcr_impact_factor) {
				cards.push(this._metricCard('JCR IF', u.jcr_impact_factor, u.jcr_quartile, u.jcr_year));
			}
			if (u.scimago_sjr) {
				cards.push(this._metricCard('SJR', u.scimago_sjr, u.scimago_best_quartile, u.scimago_year));
			}
			if (u.openalex_h_index) {
				cards.push(this._metricCard('H-Index', u.openalex_h_index, null, null));
			}
			if (u.openalex_2yr_mean_citedness) {
				cards.push(this._metricCard('2yr Cite', parseFloat(u.openalex_2yr_mean_citedness).toFixed(1), null, null));
			}
			
			if (cards.length) {
				el.innerHTML = `<div class="esj-metrics-grid">${cards.join('')}</div>`;
			}
		}
		
		_metricCard(label, value, quartile, year) {
			let qBadge = '';
			if (quartile) {
				let qClass = 'esj-q-default';
				if (quartile === 'Q1') qClass = 'esj-q1';
				else if (quartile === 'Q2') qClass = 'esj-q2';
				else if (quartile === 'Q3') qClass = 'esj-q3';
				else if (quartile === 'Q4') qClass = 'esj-q4';
				qBadge = `<span class="esj-quartile ${qClass}">${this._esc(quartile)}</span>`;
			}
			let yearStr = year ? `<span class="esj-metric-year">${year}</span>` : '';
			return `<div class="esj-metric-card">
				<div class="esj-metric-value">${this._esc(String(value))}${qBadge}</div>
				<div class="esj-metric-label">${this._esc(label)}${yearStr}</div>
			</div>`;
		}
		
		_renderDetails(u, row) {
			let el = this.querySelector('#esj-details');
			if (!el) return;
			el.innerHTML = '';
			
			let sections = [];
			
			sections.push(this._buildSection('中科院分区 (FQB)', this._fqbRows(u)));
			sections.push(this._buildSection('JCR', this._jcrRows(u)));
			sections.push(this._buildSection('Scimago', this._scimagoRows(u)));
			sections.push(this._buildSection('OpenAlex', this._openalexRows(u)));
			sections.push(this._buildSection('审稿信息 (SciRev)', this._scirevRows(u, row)));
			sections.push(this._buildSection('DOAJ', this._doajRows(u, row)));
			
			el.innerHTML = sections.filter(s => s).join('');
		}
		
		_buildSection(title, rows) {
			if (!rows || rows.length === 0) return '';
			let rowsHtml = rows.map(([k, v]) =>
				`<div class="esj-detail-row"><span class="esj-detail-key">${this._esc(k)}</span><span class="esj-detail-val">${this._esc(String(v))}</span></div>`
			).join('');
			return `<div class="esj-detail-section">
				<div class="esj-detail-title">${this._esc(title)}</div>
				${rowsHtml}
			</div>`;
		}
		
		_fqbRows(u) {
			let rows = [];
			if (u.fqb_year) rows.push(['年份', u.fqb_year]);
			if (u.fqb_major_category) rows.push(['大类学科', u.fqb_major_category]);
			if (u.fqb_major_quartile) rows.push(['大类分区', u.fqb_major_quartile]);
			if (u.fqb_top) rows.push(['Top 期刊', u.fqb_top]);
			for (let i = 1; i <= 6; i++) {
				let sub = u[`fqb_subcategory_${i}`];
				let subQ = u[`fqb_subcategory_${i}_quartile`];
				if (sub) rows.push([`小类${i}`, sub]);
				if (subQ) rows.push([`小类${i} 分区`, subQ]);
			}
			return rows;
		}
		
		_jcrRows(u) {
			let rows = [];
			if (u.jcr_year) rows.push(['年份', u.jcr_year]);
			if (u.jcr_impact_factor) rows.push(['Impact Factor', u.jcr_impact_factor]);
			if (u.jcr_quartile) rows.push(['分区', u.jcr_quartile]);
			if (u.jcr_category) rows.push(['类别', u.jcr_category]);
			return rows;
		}
		
		_scimagoRows(u) {
			let rows = [];
			if (u.scimago_year) rows.push(['年份', u.scimago_year]);
			if (u.scimago_sjr) rows.push(['SJR', u.scimago_sjr]);
			if (u.scimago_best_quartile) rows.push(['最佳分区', u.scimago_best_quartile]);
			if (u.scimago_h_index) rows.push(['H-Index', u.scimago_h_index]);
			if (u.scimago_country) rows.push(['国家', u.scimago_country]);
			return rows;
		}
		
		_openalexRows(u) {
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
		
		_scirevRows(u, row) {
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
		
		_doajRows(u, row) {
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
		
		_esc(str) {
			if (!str) return '';
			return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
		}
		
		getTranslationEl() {
			return null;
		}
		
		showNoConfig() {
			let error = this.querySelector('#esj-error');
			if (error) {
				error.hidden = false;
				error.textContent = '未配置翻译服务，请先登录恩特学术账号';
			}
		}
	}
	
	if (!customElements.get('enterscholar-journal-panel')) {
		customElements.define('enterscholar-journal-panel', EnterscholarJournalPanel);
	}
})();
