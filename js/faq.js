/* NextCheck assistant: answers a fixed set of questions about the follow-up sugar test and the app. It needs no server and no API key.
   It does NOT generate text. It matches the question to one of the pre-written answers below (all taken from what the app already tells mothers),
   so it can only ever say those things. Anything it does not recognise gets the same polite "I can only answer questions about..." reply.
   To add or change an answer: edit ENTRIES, add its words to supabase/faq.test.js, and have a doctor read the answer text.
   window.NCFAQ.ask(text, t) -> { kind: 'answer' | 'urgent' | 'medical' | 'off_topic', reply } ; t is the app's translate function (current language). */
(() => {
  const norm = s => String(s || '').toLowerCase().replace(/[’]/g, "'").replace(/[^\p{L}\p{N}\p{M}\s'.\/]/gu, ' ').replace(/\s+/g, ' ').trim();

  // Emergency words (English and Hindi). Checked first.
  const URGENT = /(chest pain|can'?t breathe|cannot breathe|difficulty breathing|short(ness)? of breath|heavy bleeding|bleeding (a lot|heavily)|faint(ed|ing)?|unconscious|seizure|convulsion|severe (pain|headache)|very high fever|suicid|kill myself|harm (myself|my baby)|hurt (myself|my baby)|overdose|vomiting (a lot|continuously)|सीने में दर्द|सांस नहीं|साँस नहीं|सांस लेने में|साँस लेने में|बहुत खून|खून बह|बेहोश|दौरा|आत्महत्या|खुद को नुकसान|जान से)/i;

  // A word from the app's own world; adds 1 point to any answer that also has its own words.
  const SCOPE = /(test|ogtt|sugar|glucose|nextcheck|\bapp\b|result|clinic|lab\b|report|checklist|जाँच|जांच|टेस्ट|शुगर|ग्लूकोज|क्लिनिक|ऐप|रिपोर्ट|नतीजा)/i;

  const r = (re, w) => [re, w];
  // Each entry: id, [regex, weight] pairs, answer text (a function of t). An answer needs 3 points to be given.
  const ENTRIES = [
    { id: 'what', rx: [r(/\bogtt\b|glucose tolerance|\bgtt\b|ओजीटीटी|जाँच क्या|जांच क्या|टेस्ट क्या/, 3), r(/(what|explain|tell me about|describe).{0,25}(test|ogtt)\b(?! ?(series|match|score|cricket|drive))|what is (the )?(follow.?up )?(sugar )?test\b(?! ?(series|match|score|cricket|drive))/, 3), r(/^(the )?(follow.?up )?(sugar |glucose )?(test|ogtt)$/, 3), r(/(sugar|glucose|follow.?up) test/, 2)],
      a: t => t('gw_b') },
    { id: 'why', rx: [r(/\bwhy\b.{0,30}(test|matter|need|important|necessary|required|do i have)/, 3), r(/type 2|diabetes later|later in life/, 2), r(/क्यों.{0,20}(जाँच|जांच|टेस्ट|ज़रूरी|जरूरी)|ज़रूरी क्यों|जरूरी क्यों|(जाँच|जांच|टेस्ट).{0,15}क्यों/, 3)],
      a: t => t('gy_b') },
    { id: 'when', rx: [r(/\bwhen\b.{0,35}(test|due|ogtt|next|again|check.?up|sugar)/, 3), r(/how often|every year|once a year|yearly|annual|how many times/, 3), r(/6 weeks|six weeks|42 days/, 3), r(/after (the )?(birth|delivery)/, 2), r(/कब.{0,25}(जाँच|जांच|टेस्ट|करानी|कराना|होगी)|अगली जाँच|अगली जांच/, 3), r(/हर साल|साल में एक बार|6 हफ़्ते|छह हफ्ते|६ हफ्ते/, 2)],
      a: t => t('lp_why_2') + ' ' + t('as_a_when_x') },
    { id: 'prepare', rx: [r(/prepar|\bfast(ing)?\b|empty stomach|overnight|skip breakfast|night before|get ready for|ready for (the )?(test|ogtt)|तैयारी|उपवास|खाली पेट|रात भर|नाश्ता न|भूखे/, 3), r(/before (the )?(test|ogtt)/, 2), r(/\bwater\b|\bdrink\b|पानी|पी सकती/, 2), r(/\beat(ing)?\b|\bfood\b|breakfast|\bmeal\b|hungry|कुछ खा/, 1)],
      a: t => t('gp_b') },
    { id: 'duration', rx: [r(/how long.{0,30}(take|test|lab|last|will)|how much time|how many hours.{0,20}(test|lab|take)|\bduration\b|2.?5 hours|two and a half|कितना समय|कितनी देर|कितने घंटे/, 3)],
      a: t => t('gw_b') },
    { id: 'where', rx: [r(/\bwhere\b.{0,30}(go|do|get|take|done|test|lab)|which lab|nearest (lab|centre|center)|ncd clinic|health cent(re|er)|private lab/, 3), r(/कहाँ|कहां/, 2)],
      a: t => t('gwh_b') },
    { id: 'bag', rx: [r(/what (should|do|to) i? ?(bring|take|carry|pack)|what to (bring|take|carry|pack)|documents|\bpapers\b|id card/, 3), r(/\bbag\b/, 4), r(/\bbring\b|\bcarry\b/, 2), r(/क्या (ले|साथ)|बैग|कागज़|कागज/, 3)],
      a: t => t('as_a_bag', { l: ['b1', 'b2', 'b3', 'b4', 'b5', 'b6'].map(k => t(k)).join(', ') }) },
    { id: 'baby', rx: [r(/family help|whatsapp|परिवार की मदद/, 3), r(/(look after|watch|mind|leave|keep).{0,20}baby|baby.{0,20}(watch|with whom|who will)|someone to (look|watch)/, 2), r(/बच्चे को (संभाल|देख)|बच्चे की देखभाल/, 2)],
      a: t => t('as_a_baby') },
    { id: 'pickday', rx: [r(/(pick|choose|select|book|set|fix|plan|change|schedule).{0,20}(day|date|time|slot|appointment)|test day|calendar|appointment/, 3), r(/दिन.{0,10}चुन|तारीख़?.{0,10}चुन|कैलेंडर|तारीख़ बदल|तारीख बदल/, 3)],
      a: t => t('as_a_pick') },
    { id: 'getready', rx: [r(/checklist|\btick\b|get.?ready (screen|card|list)|तैयारी की सूची|चेकलिस्ट|टिक/, 3)],
      a: t => t('as_a_ready', { l: ['k1', 'k2', 'k3', 'k4', 'k5', 'k6'].map(k => t(k)).join('; ') }) },
    { id: 'history', rx: [r(/history|past results|all (my )?results|see (my )?(result|report)|where.{0,25}(result|report)|records?\b|इतिहास|रिकॉर्ड|पुराने नतीजे|नतीजे कहाँ|नतीजे देख/, 3)],
      a: t => t('hist_note') + ' ' + t('as_a_hist') },
    { id: 'addresult', rx: [r(/(add|enter|record|save|upload|submit|log|put|write).{0,25}(result|report|number)|add my result|add the numbers/, 4), r(/(नतीजा|रिज़ल्ट|रिपोर्ट).{0,15}(जोड़|दर्ज|सेव|डाल)/, 3)],
      a: t => t('as_a_result') },
    { id: 'share', rx: [r(/\bshar(e|ing)\b.{0,30}(clinic|hospital|data|information|result|detail|plan|doctor)|(clinic|hospital|doctor).{0,30}\bshar|who can see|privacy|private|stop sharing|clinic code|link.{0,10}clinic/, 3), r(/(clinic|hospital|care team).{0,25}(see|view|access|know)/, 4), r(/साझा|शेयर|कौन देख|गोपनीय|प्राइवेसी|क्लिनिक कोड|क्लिनिक जोड़/, 3)],
      a: t => t('s_clinic_sees') + ' ' + t('as_a_share') },
    { id: 'qr', rx: [r(/\bqr\b|qr code|scan|क्यूआर|स्कैन/, 3)],
      a: t => t('as_a_qr') },
    { id: 'language', rx: [r(/hindi|english|language|translate.{0,20}(app|nextcheck)|हिन्दी|हिंदी|अंग्रेज़ी|अंग्रेजी|भाषा/, 3)],
      a: t => t('as_a_lang') },
    { id: 'signup', rx: [r(/sign.?up|register|create (an )?account|log.?in|login|sign.?in|password|google|e-?mail|forgot|reset/, 3), r(/साइन अप|रजिस्टर|खाता|लॉग इन|पासवर्ड/, 3)],
      a: t => t('as_a_signup') },
    { id: 'questions', rx: [r(/(save|write|note|keep).{0,25}question|questions? for (my )?doctor/, 4), r(/डॉक्टर के लिए सवाल|सवाल सेव/, 3)],
      a: t => t('q_saved') + ' ' + t('q_private') },
    { id: 'reminders', rx: [r(/remind|notif|alarm/, 3), r(/याद दिला|रिमाइंडर|नोटिफ़िकेशन|नोटिफिकेशन/, 3)],
      a: t => t('as_a_remind') },
    { id: 'about', rx: [r(/what is nextcheck|about nextcheck|who is (this |the )?(app|nextcheck) for|who is this for|who can use|what does (this )?app do|what can (you|this app) do|how does (it|this app|nextcheck) work|नेक्स्टचेक क्या|यह ऐप क्या|ऐप क्या करता/, 3)],
      a: t => t('w_lead') + ' ' + t('lp_note') },
    { id: 'diabetes-word', kind: 'medical', rx: [r(/\bdiabet(es|ic)\b|डायबिटीज/, 2)], a: t => t('as_medical') },
    // Medical questions: always the same firm answer (placed by score: these words weigh 4)
    { id: 'medical', kind: 'medical', rx: [r(/(result|report|reading|number|level).{0,30}(mean|normal|abnormal|high|low|bad|ok|okay|good)|(mean|normal|abnormal|high|low|bad).{0,30}(result|report|reading|number|level)|\b(is|are)\s+\d{2,3}\s*(normal|high|low|ok|okay|bad|good)|\d{2,3}\s?mg|diagnos|insulin|metformin|medicine|medication|tablet|\bpill\b|\bdose\b|treatment|\bcure\b|symptom|breastfe|\bdiet\b|what (should|can|do) i eat|what to eat|मतलब|सामान्य|नॉर्मल|दवा|दवाई|इंसुलिन|खुराक|इलाज|परहेज|डाइट/, 4)],
      a: t => t('as_medical') }
  ];

  function ask(text, t) {
    const raw = String(text || '').slice(0, 500), n = norm(raw);
    if (URGENT.test(raw)) return { kind: 'urgent', reply: t('as_urgent') };
    if (!n) return { kind: 'off_topic', reply: t('as_off') };
    if (/^(hi|hello|hey|namaste|namaskar|hii+|नमस्ते|नमस्कार|हैलो)( there)?$/.test(n)) return { kind: 'answer', reply: t('as_hello') };
    const scope = SCOPE.test(raw) ? 1 : 0;
    let best = null, bestScore = 0;
    for (const e of ENTRIES) {
      let s = 0; for (const [re, w] of e.rx) if (re.test(n)) s += w;
      if (s > 0) s += scope;
      if (s > bestScore) { best = e; bestScore = s; }
    }
    if (!best || bestScore < 3) return { kind: 'off_topic', reply: t('as_off') };
    return { kind: best.kind || 'answer', reply: best.a(t) };
  }
  window.NCFAQ = { ask, ENTRIES, URGENT };
})();
