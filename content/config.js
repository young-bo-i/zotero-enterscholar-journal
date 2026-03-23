/* global Zotero */

if (typeof Zotero.EnterscholarJournal === 'undefined') {
	Zotero.EnterscholarJournal = {};
}

Zotero.EnterscholarJournal.Config = {
	getForumURL() {
		return Zotero.Prefs.get('extensions.enterscholar.forumURL', true)
			|| 'https://enterscholar.com';
	},
	
	getJournalQueryURL() {
		let base = this.getForumURL();
		let endpoint = Zotero.Prefs.get('extensions.enterscholar.journalEndpoint', true)
			|| '/zotero-bridge/v1/jnl/query';
		return base + endpoint;
	},
};
