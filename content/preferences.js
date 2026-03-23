/* global Zotero, document, Services, MozXULElement */

MozXULElement.insertFTLIfNeeded('enterscholar-journal.ftl');

Zotero.EnterscholarJournal.Preferences = {
	init() {
		this.updateAccountUI();
	},
	
	updateAccountUI() {
		let isLoggedIn = Zotero.EnterscholarJournal.Auth.isLoggedIn;
		let username = Zotero.EnterscholarJournal.Auth.username;
		
		let notLoggedIn = document.getElementById('esj-pref-not-logged-in');
		let loggedIn = document.getElementById('esj-pref-logged-in');
		let usernameLabel = document.getElementById('esj-pref-username-label');
		
		if (isLoggedIn) {
			notLoggedIn.hidden = true;
			loggedIn.hidden = false;
			usernameLabel.value = '已登录：' + (username || '用户');
		}
		else {
			notLoggedIn.hidden = false;
			loggedIn.hidden = true;
		}
	},
	
	async login() {
		let loginBtn = document.getElementById('esj-pref-login-btn');
		loginBtn.disabled = true;
		
		try {
			await Zotero.EnterscholarJournal.Auth.login();
			this.updateAccountUI();
			try { Zotero.EnterscholarJournal._refreshAllSections(); } catch (e) {}
		}
		catch (e) {
			Zotero.logError(e);
			if (e.message !== '登录已取消') {
				Services.prompt.alert(null, 'Journal Info of Enterscholar', e.message);
			}
		}
		finally {
			loginBtn.disabled = false;
		}
	},
	
	async logout() {
		try {
			Zotero.Prefs.set('extensions.enterscholar.userApiKey', '', true);
			Zotero.Prefs.set('extensions.enterscholar.username', '', true);
		}
		catch (e) {}
		this.updateAccountUI();
		try { Zotero.EnterscholarJournal._refreshAllSections(); } catch (e) {}
	},
};
