// Real syncing between the two phones, through Supabase.
//
// Changes show up on screen straight away, wait in a small outbox, and are sent
// as soon as there's a connection. After that the phone fetches the shared
// picture again. Who can read or change what is decided by supabase/setup.sql.

const OUTBOX = 'daily-dose:outbox:v1';
const SESSION = 'daily-dose:session'; // where Supabase keeps the sign-in

// Turns the server's reply into the shape the screen uses.
export function fromSnapshot(snap) {
  const days = {};
  const slot = (day, side) => {
    days[day] ||= { a: { done: [], answer: '' }, b: { done: [], answer: '' } };
    return days[day][side];
  };
  snap.checks.forEach((c) => slot(c.day, c.side).done.push(c.habit));
  snap.answers.forEach((x) => { slot(x.day, x.side).answer = x.body; });
  // `answered` means "yes, but still sealed" when there is no text beside it.
  [...snap.answered, ...snap.showed_up].forEach((x) => { slot(x.day, x.side).answered = true; });
  const zones = Object.fromEntries(snap.members.filter((m) => m.zone).map((m) => [m.side, { city: m.city, zone: m.zone }]));
  return { me: snap.me, days, habits: snap.habits, calls: snap.calls, zones };
}

// Worth another go later, as opposed to a change the server said no to.
const isTemporary = ({ status }) => !status || status === 401 || status === 408 || status === 429 || status >= 500;

export function createLive({ url, publishableKey }, { onData, onSignedIn, onSignedOut, onStatus }) {
  const client = window.supabase.createClient(url, publishableKey, { auth: { storageKey: SESSION, detectSessionInUrl: false } });
  let outbox = [];
  let owner; // whose changes these are, so they never go out under the other person's name
  try { ({ owner, items: outbox } = JSON.parse(localStorage.getItem(OUTBOX))); } catch { /* start empty */ }
  let changes = 0; // goes up with every local change
  let running = null;
  let again = false;
  let signedIn = false;
  let channel;

  const keep = () => {
    try { localStorage.setItem(OUTBOX, JSON.stringify({ owner, items: outbox })); } catch { /* sent while open, at least */ }
  };

  const hasSession = () => {
    try { return Boolean(localStorage.getItem(SESSION)); } catch { return false; }
  };

  async function pass() {
    while (outbox.length) {
      const [next] = outbox;
      const reply = await client.rpc(next.fn, next.args);
      if (!signedIn) return;
      if (reply.error && isTemporary(reply)) { onStatus('waiting'); return; }
      // Sent, or turned down for good. Either way the fetch below shows the truth.
      outbox.shift();
      keep();
    }
    const before = changes;
    const { data, error } = await client.rpc('snapshot');
    if (!signedIn) return;
    if (error) { onStatus('offline'); return; }
    if (before !== changes) { again = true; return; } // something changed meanwhile, so this picture is old
    if (!data) { onStatus('unlinked'); return; }
    onData(fromSnapshot(data));
    onStatus('ok');
  }

  // One pass at a time. Asking during a pass queues exactly one more.
  function sync() {
    // Opened offline: ask Supabase to pick the sign-in back up. It reports in below.
    if (!signedIn) return hasSession() ? client.auth.getSession() : Promise.resolve();
    if (running) { again = true; return running; }
    running = (async () => {
      do { again = false; await pass(); } while (again && signedIn);
    })().catch(() => onStatus('offline')).finally(() => { running = null; });
    return running;
  }

  function listen() {
    let timer;
    channel = client.channel('daily-dose')
      .on('postgres_changes', { event: '*', schema: 'public' }, () => {
        clearTimeout(timer);
        timer = setTimeout(sync, 150); // several changes often land together
      })
      .subscribe((status) => { if (status === 'SUBSCRIBED') sync(); });
  }

  client.auth.onAuthStateChange((event, session) => {
    // Supabase asks that its own calls not be made inside this callback.
    setTimeout(() => {
      if (session && !signedIn) {
        signedIn = true;
        if (owner !== session.user.id) { owner = session.user.id; outbox = []; keep(); }
        onSignedIn();
        listen();
        sync();
      } else if (event === 'INITIAL_SESSION' && !session && hasSession()) {
        onStatus('offline'); // still signed in, just can't check right now
      } else if (event === 'SIGNED_OUT' || (event === 'INITIAL_SESSION' && !session)) {
        signedIn = false;
        if (channel) client.removeChannel(channel);
        channel = null;
        onSignedOut();
      }
    }, 0);
  });

  return {
    sync,
    send(fn, args) {
      changes += 1;
      outbox.push({ fn, args });
      keep();
      return sync();
    },
    pending: () => outbox.length,
    signIn: (email, password) => client.auth.signInWithPassword({ email, password }),
    signOut: () => {
      outbox = [];
      keep();
      return client.auth.signOut({ scope: 'local' });
    },
    setPassword: (password) => client.auth.updateUser({ password }),
  };
}

