// One-off Page Authority Pro -> CTRL Marketing content migration.
//
//   node --env-file=.env.local scripts/sanity-rebrand.mjs            preview only
//   node --env-file=.env.local scripts/sanity-rebrand.mjs --apply    write text changes
//   ... --apply --after-deploy    also remove the CMS logo workaround and old share image
//
// Run --after-deploy only once the new frontend is live: the old frontend relies
// on the workaround to size the logo.
import { writeFileSync } from 'node:fs';
import { createClient } from 'next-sanity';

const apply = process.argv.includes('--apply');
const afterDeploy = process.argv.includes('--after-deploy');

const client = createClient({
	projectId: process.env.NEXT_PUBLIC_SANITY_PROJECT_ID,
	dataset: process.env.NEXT_PUBLIC_SANITY_DATASET,
	token: process.env.SANITY_API_TOKEN,
	apiVersion: '2025-02-19',
	useCdn: false,
	perspective: 'raw',
});

// Social profiles and the Google Maps embed are third-party identifiers: they
// change only once the profiles themselves are renamed.
const SKIP_FIELDS = new Set(['socialMedia', 'footerMapEmbed', 'headerScripts']);

const rewrite = (value) =>
	value
		.replace(/info@pageauthoritypro\.com/gi, 'info@ctrlmarketing.com')
		.replace(/https:\/\/page-authority-pro-five\.vercel\.app/gi, 'https://www.ctrlmarketing.com')
		.replace(/PAGE AUTHORITY( PRO)?(?= IN NUMBERS)/g, 'CTRL MARKETING')
		.replace(/page authority pro/g, 'ctrl marketing')
		.replace(/Page Authority( Pro)?/g, 'CTRL Marketing')
		.replace(/\bPAP\b/g, 'CTRL Marketing');

function transform(value, path, changes) {
	if (typeof value === 'string') {
		const next = rewrite(value);
		if (next !== value) changes.push({ path, before: value, after: next });
		return next;
	}
	if (Array.isArray(value)) return value.map((item, i) => transform(item, `${path}[${item?._key ?? i}]`, changes));
	if (value && typeof value === 'object') {
		const out = {};
		for (const [key, child] of Object.entries(value)) {
			// The old Twitter handle has no confirmed replacement, so it is removed.
			if (key === 'twitterHandle' && /pageauthority/i.test(child)) {
				changes.push({ path: `${path}.${key}`, before: child, after: '(removed)' });
				continue;
			}
			out[key] = key.startsWith('_') ? child : transform(child, `${path}.${key}`, changes);
		}
		return out;
	}
	return value;
}

const docs = await client.fetch('*[!(_type match "system.*") && !(_type match "sanity.*")]');
const transaction = client.transaction();
const backup = [];
let total = 0;

for (const doc of docs) {
	const changes = [];
	const set = {};
	const unset = [];

	for (const [key, value] of Object.entries(doc)) {
		if (key.startsWith('_') || SKIP_FIELDS.has(key)) continue;
		const before = changes.length;
		const next = transform(value, key, changes);
		if (changes.length > before) set[key] = next;
	}

	if (doc._id === 'globalConfiguration') {
		for (const key of ['logo', 'headerLogo', 'footerLogo']) {
			if (doc[key] && doc[key].alt !== 'CTRL Marketing') {
				set[key] = { ...doc[key], alt: 'CTRL Marketing' };
				changes.push({ path: `${key}.alt`, before: doc[key].alt, after: 'CTRL Marketing' });
			}
		}
		if (afterDeploy && doc.headerScripts?.includes('ctrl-menu-logo')) {
			unset.push('headerScripts');
			changes.push({ path: 'headerScripts', before: 'logo sizing workaround', after: '(removed)' });
		}
	}

	// The homepage share image is a screenshot of the old site.
	if (afterDeploy && doc.seo?.ogImage?.asset?._ref?.startsWith('image-41e9f23dfc')) {
		if (set.seo) delete set.seo.ogImage;
		unset.push('seo.ogImage');
		changes.push({ path: 'seo.ogImage', before: 'old site screenshot', after: '(default CTRL image)' });
	}

	if (!changes.length) continue;
	total += changes.length;
	backup.push(doc);
	console.log(`\n${doc._id} (${doc._type})`);
	for (const c of changes) console.log(`  ${c.path}\n    - ${c.before.slice(0, 100)}\n    + ${c.after.slice(0, 100)}`);
	// ifRevisionId aborts the whole transaction if someone edits in the meantime.
	transaction.patch(doc._id, (patch) => {
		const guarded = patch.ifRevisionId(doc._rev).set(set);
		return unset.length ? guarded.unset(unset) : guarded;
	});
}

console.log(`\n${total} changes in ${backup.length} documents.`);

if (!apply) {
	console.log('Preview only. Nothing was written.');
} else if (backup.length) {
	const file = `sanity-rebrand-backup-${Date.now()}.json`;
	writeFileSync(file, JSON.stringify(backup, null, 2));
	await transaction.commit();
	console.log(`Applied. Original documents saved to ${file}`);
}
