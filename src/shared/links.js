// Bifrost — web addresses without what's in them only to follow you: campaign tags (utm_source), click ids (fbclid, gclid),
// who shared it with whom (YouTube's si, Instagram's igsh), and the hop through another site's counter. What a page needs
// to be the page it is stays, byte for byte. Used wherever an address is copied.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WBLinks = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // On any site: names nothing else uses.
  const ANY = new RegExp('^(?:' + [
    'utm_[a-z0-9_]+', 'mtm_[a-z]+', 'matomo_[a-z]+', 'pk_(?:campaign|kwd|keyword|source|medium|content|cid)', 'piwik_[a-z]+', 'hsa_[a-z]+', 'stm_[a-z]+',
    'fbclid', 'fb_(?:action_ids|action_types|source|ref|comment_id)', 'gclid', 'gclsrc', 'dclid', 'gbraid', 'wbraid', 'gad', 'gad_source', 'gad_campaignid', 'srsltid', '_ga', '_gl', '_gac',
    'msclkid', 'twclid', 'ttclid', 'yclid', 'ysclid', 'li_fat_id', 'epik', 'irclickid', 'irgwc', 'rdt_cid', 'sccid', 'ndclid', 'tblci', 'obclid', 'dicbo', 'wickedid', 'rb_clickid', 'cjevent', 'awc', 'zanpid',
    'igsh', 'igshid', 'mibextid', 'mc_cid', 'mc_eid', 'mkt_tok', '_hsenc', '_hsmi', '__hs(?:tc|sc|fp)', 'hsctatracking', '_openstat', 'oly_(?:anon|enc)_id', 'vero_(?:id|conv)', 'ml_subscriber(?:_hash)?',
    's_cid', 's_kwcid', 'ck_subscriber_id', '_kx', 'bsft_[a-z]+', 'spm_id_from', 'guce_referrer(?:_sig)?', 'guccounter', 'trk_(?:contact|msg|module|sid)', 'ns_(?:campaign|mchannel|source|linkname|fee)', 'at_(?:campaign(?:_type)?|medium|custom\\d|ptr_name|link_[a-z]+|format|bbc_team)', 'cmpid', 'wt\\.?mc_id', 'wt_mc(?:_o)?', 'xtor',
  ].join('|') + ')$', 'i');

  // On their own sites only: names that mean something else elsewhere.
  const SITES = [
    [/(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/, /^(si|feature|pp|ab_channel|embeds_[a-z_]+|source_ve_path|cbrd|ucbcbx|kw|attr_tag)$/],
    [/(^|\.)spotify\.com$/, /^(si|sp_cid|sp_ac|sp_gaid|sp_aid|go|nd|dlsi|_branch_match_id|_branch_referrer)$/],
    [/(^|\.)(x|twitter)\.com$/, /^(s|t|ref_src|ref_url|cn|cxt|twcamp|twterm|twgr)$/],
    [/(^|\.)reddit\.com$/, /^(share_id|rdt|ref|ref_source|ref_campaign|correlation_id|post_fullname|post_index|%24deep_link|\$deep_link|\$3p|_branch_match_id)$/],
    [/(^|\.)tiktok\.com$/, /^(_r|_t|_d|is_from_webapp|is_copy_url|sender_device|sender_web_id|web_id|share_app_id|share_link_id|share_item_id|tt_from|u_code|preview_pb|checksum|sec_user_id|sec_uid|source|timestamp|user_id|ug_btm|social_sharing|enable_checksum)$/],
    [/(^|\.)instagram\.com$/, /^(ig_rid|ig_mid|ig_web_copy_link)$/],
    [/(^|\.)(facebook\.com|fb\.watch|messenger\.com)$/, /^(__cft__(\[\d+\])?|__tn__|__eep__|__xts__(\[\d+\])?|rdid|share_url|sfnsn|extid|_rdc|_rdr|fref|hc_ref|hc_location|hrc|refid|eid|comment_tracking|ref|paipv|locale2|m_entstream_source|notif_t|notif_id)$/],
    [/(^|\.)linkedin\.com$/, /^(trk|trkinfo|trackingid|lipi|licu|midtoken|midsig|eid|refid|rcm|originalsubdomain|li[a-z]*trk|otptoken|trkemail)$/i],
    // (the affiliate a link is from, its tag, isn't about you: it stays)
    [/(^|\.)amazon\.[a-z.]+$/, /^(pd_rd_[a-z]+|pf_rd_[a-z]+|_encoding|qid|sr|crid|sprefix|ref|ref_|refrid|cv_ct_[a-z]+|content-id|dib|dib_tag|social_share|starsleft|skiptwisterog|psr|spla|sp_csd|ingress|visitid|adgrpid|hv[a-z]+|smid_ref|pldnsite|hydadcr|mcid|store_ref|aaxitk|smid_src|rnid|kc_[a-z]+|m_src|dchild|ds)$/i],
    [/(^|\.)ebay\.[a-z.]+$/, /^(_trkparms|_trksid|_from|hash|amdata|media|ssspo|sssrc|ssuid|widget_ver|var_ref|itmmeta|itmprp|epid_ref)$/],
    [/(^|\.)aliexpress\.[a-z.]+$/, /^(spm|scm|scm_id|scm-url|pvid|algo_[a-z_]+|btsid|ws_ab_test|initiative_id|terminal_id|sk|gps-id|curpagelogid|pdp_npi|pdp_ext_f|utparam[a-z-]*|_p_origin_prod|_t|cv|af|dp|gatewayadapt)$/i],
    [/(^|\.)etsy\.com$/, /^(ref|click_key|click_sum|ga_[a-z_]+|organic_search_click|frs|sts|content_source|pro|bes|etp|plkey|ls|sr_gallery[a-z0-9_-]*|logging_key)$/],
    [/^(www\.|maps\.|news\.|images\.)?google\.[a-z.]+$/, /^(ved|ei|sa|sca_esv|sca_upv|sclient|gs_lcp|gs_lcrp|gs_lp|gs_ssp|gs_l|aqs|oq|biw|bih|dpr|uact|iflsig|sxsrf|rlz|sourceid|cd|esrc|usg|pccc|cad|vet|cshid|ictx|fbs|stick|sei|g_st|g_ep|entry)$/],
    [/(^|\.)bing\.com$/, /^(form|cvid|gs_lcrp|pc|qs|sc|sk|sp|lq|pq|ghc|ghsh|ghacc|ghpl|refig|toWww|redig|ig|ntb|fclid|ptn|hsh|msockid)$/i],
    [/(^|\.)(nytimes|washingtonpost|theatlantic|wsj|bloomberg|cnn|theguardian|bbc|forbes|businessinsider)\.(com|co\.uk)$/, /^(smid|smtyp|referringsource|cndid|esrc|mbid|itid|sref_src|cmp|ocid|sh|ito|algo|fbog|cid|campaign_id|emc|instance_id|nl|regi_id|segment_id|te|user_id|mod|reflink)$/i],
    [/(^|\.)medium\.com$/, /^(source|sk_ref|gi|_branch_match_id)$/],
    [/(^|\.)(twitch\.tv|soundcloud\.com|pinterest\.com|quora\.com|imdb\.com|tumblr\.com|walmart\.com|target\.com|bestbuy\.com)$/, /^(tt_medium|tt_content|si|in_ref|invite_code|sender|sfo|ref_|pf_rd_[a-z]+|pd_rd_[a-z]+|ch|oid|share|srid|target_type|r_ref|triedredirect|athcpid|athpgid|athcgid|athznid|athieid|athstid|athguid|athancid|athena|athbdg|adsredirect|afid|cpng|lnk|extid|loc|acampid|irpid)$/i],
    [/(^|\.)substack\.com$/, /^(r|triedredirect|showwelcome(onshare)?|isfreemail|publication_id|post_id)$/i],
    [/(^|\.)bilibili\.com$/, /^(vd_source|share_[a-z_]+|unique_k|bbid|from_source|from_spmid|timestamp|ts|mid|plat_id|is_story_h5)$/],
    [/(^|\.)(msn|microsoft)\.com$/, /^(ocid|cvid|ei|pc|wt\.mc_id|icid|rtc)$/i],
    [/(^|\.)github\.com$/, /^(ref_product|ref_type|ref_style|ref_plan|ref_page|ref_cta|ref_loc|notification_referrer_id)$/],
  ];

  // Another site's counter on the way to where a link goes: the address it goes to, in the parameter that has it.
  const HOPS = [
    [/^(www\.)?google\.[a-z.]+$/, /^\/url$/, ['q', 'url']], [/^l[m]?\.(facebook|instagram|messenger)\.com$/, /^\/(l\.php)?$/, ['u']], [/^(www\.)?facebook\.com$/, /^\/l\.php$/, ['u']],
    [/^(www\.)?youtube\.com$/, /^\/redirect$/, ['q']], [/^out\.reddit\.com$/, /./, ['url']], [/^(www\.)?reddit\.com$/, /^\/media$/, ['url']], [/^(www\.|html\.|lite\.)?duckduckgo\.com$/, /^\/l\/?$/, ['uddg']],
    [/^(www\.)?linkedin\.com$/, /^\/(safety\/go|redir\/redirect)\/?$/, ['url']], [/^t\.umblr\.com$/, /^\/redirect$/, ['z']], [/^steamcommunity\.com$/, /^\/linkfilter\/?$/, ['u', 'url']],
    [/^(www\.)?(vk\.com|vkontakte\.ru)$/, /^\/away\.php$/, ['to']], [/^slack-redir\.net$/, /^\/link$/, ['url']], [/^(www\.)?tiktok\.com$/, /^\/link\/v2$/, ['target']], [/^exit\.sc$/, /^\/$/, ['url']], [/^(gate|www)\.sc$/, /^\/$/, ['url']],
  ];

  // (an address signed as a whole, as downloads from storage are: a parameter less and it doesn't open)
  const SIGNED = /[?&;](x-amz-signature|x-goog-signature|signature|sig|hmac|awsaccesskeyid|googleaccessid|policy|key-pair-id|__token__|verify|hdnea|hdnts)=/i;

  const nameOf = (part) => { const n = part.split('=', 1)[0]; try { return decodeURIComponent(n.replace(/\+/g, ' ')); } catch { return n; } };

  function clean(url, depth = 0) {
    const s = String(url == null ? '' : url);
    if (!/^https?:\/\//i.test(s) || s.length > 20000) return s;
    let u;
    try { u = new URL(s); } catch { return s; }
    const host = u.hostname.toLowerCase();
    if (depth < 3) {
      for (const [h, p, keys] of HOPS) {
        if (!h.test(host) || !p.test(u.pathname)) continue;
        const to = keys.map((k) => u.searchParams.get(k)).find((v) => v && /^https?:\/\/[^/\s]+/i.test(v));
        if (to) return clean(to, depth + 1);
      }
    }
    // (Bing's has it scrambled)
    if (/(^|\.)bing\.com$/.test(host) && u.pathname === '/ck/a' && depth < 3) {
      try { const to = atob(String(u.searchParams.get('u') || '').slice(2).replace(/-/g, '+').replace(/_/g, '/')); if (/^https?:\/\/[^/\s]+/i.test(to)) return clean(to, depth + 1); } catch { /* another kind */ }
    }
    if (SIGNED.test(u.search)) return s;
    const own = SITES.filter(([h]) => h.test(host)).map(([, n]) => n);
    const junk = (part) => { const n = nameOf(part); return ANY.test(n) || own.some((re) => re.test(n)); };
    // (the text itself is cut, so what stays is written just as it was)
    const hash = s.indexOf('#'), before = hash < 0 ? s : s.slice(0, hash);
    let after = hash < 0 ? '' : s.slice(hash);
    const q = before.indexOf('?');
    let base = q < 0 ? before : before.slice(0, q), query = q < 0 ? '' : before.slice(q + 1);
    if (query && query.split('&').some((p) => p && junk(p))) query = query.split('&').filter((p) => p === '' || !junk(p)).join('&').replace(/^&+|&+$/g, '');
    else if (q >= 0) { base = before; query = ''; }
    // (tags after the #, as some mail and feeds put them; not a place in the page, nor an app's own address)
    if (/^#[^/!:]*=/.test(after)) { const left = after.slice(1).split('&'); const keep = left.filter((p) => !ANY.test(nameOf(p))); if (keep.length !== left.length) after = keep.length ? '#' + keep.join('&') : ''; }
    // (Amazon's is in the path as well)
    if (/(^|\.)amazon\.[a-z.]+$/.test(host)) base = base.replace(/\/ref=[^/]*\/?$/i, '');
    const out = base + (query ? '?' + query : '') + after;
    return out === s ? s : out;
  }

  // Text that's one web address and nothing else, cleaned; any other text as it is.
  function cleanText(text) {
    const s = String(text), t = s.trim();
    return /^https?:\/\/\S+$/i.test(t) && t.length < 20000 ? s.replace(t, () => clean(t)) : s;
  }

  // Whether a link is one of a site's own: to the same site, or its short address. (A page that makes campaign links has a
  // button that copies one for somebody else's site, tags and all, and that's what it's for.)
  const KIN = [['youtube.com', 'youtu.be'], ['x.com', 'twitter.com', 't.co'], ['facebook.com', 'fb.watch', 'fb.com', 'fb.me'], ['instagram.com', 'instagr.am'], ['reddit.com', 'redd.it'], ['spotify.com', 'spotify.link'], ['pinterest.com', 'pin.it'], ['linkedin.com', 'lnkd.in'], ['twitch.tv', 'twitch.com'], ['bilibili.com', 'b23.tv']];
  const base = (host) => { const p = String(host).toLowerCase().replace(/\.$/, '').split('.'); if (/^[\d.]+$|:/.test(host)) return host; return p.slice(p.length > 2 && p[p.length - 1].length === 2 && p[p.length - 2].length <= 3 ? -3 : -2).join('.'); };
  function own(pageUrl, link) {
    let a, b;
    try { a = base(new URL(pageUrl).hostname); b = base(new URL(String(link).trim()).hostname); } catch { return false; }
    if (a === b || KIN.some((k) => k.includes(a) && k.includes(b))) return true;
    return /^amazon\./.test(a) && (/^amazon\./.test(b) || b === 'a.co' || b === 'amzn.to');
  }

  return { clean, cleanText, own };
});
