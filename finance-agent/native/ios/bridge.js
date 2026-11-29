// Bridge between the Hearth page and iOS. The page calls window.HearthNative.*; each call is posted here.
import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';

// Runs in the page before its own scripts, so the page sees window.HearthNative at startup.
export const BRIDGE_JS = `
  (function () {
    function post(type, payload) { window.ReactNativeWebView.postMessage(JSON.stringify({ type: type, payload: payload })); }
    window.HearthNative = {
      platform: 'ios',
      haptic: function (kind) { post('haptic', String(kind || 'light')); },
      saveFile: function (name, text) { post('saveFile', { name: String(name), text: String(text) }); },
      scheduleAlerts: function (json) { post('scheduleAlerts', String(json)); },
      setWidget: function (json) { post('setWidget', String(json)); }
    };
  })();
  true;
`;

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

let lastAlerts = null;

async function scheduleAlerts(json) {
  if (json === lastAlerts) return; // the page calls this after every save; only reschedule on change
  lastAlerts = json;
  let list = [];
  try { list = JSON.parse(json) || []; } catch { return; }
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!list.length) return; // reminders are off, or nothing is coming up
  let perm = await Notifications.getPermissionsAsync();
  if (!perm.granted && perm.canAskAgain) perm = await Notifications.requestPermissionsAsync();
  if (!perm.granted) return;
  const now = Date.now();
  for (const a of list.slice(0, 30)) {
    // 9am local time the day before the expected charge.
    const [y, m, d] = String(a.date).split('-').map(Number);
    const when = new Date(y, m - 1, d - 1, 9, 0, 0);
    if (!(when.getTime() > now)) continue;
    await Notifications.scheduleNotificationAsync({
      content: { title: `${a.title} charges tomorrow`, body: `About $${Number(a.amount).toFixed(2)}. Still using it?` },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when },
    });
  }
}

async function saveFile({ name, text }) {
  const safe = String(name).replace(/[^A-Za-z0-9._-]/g, '_') || 'hearth-backup.hearth';
  const file = new File(Paths.cache, safe);
  file.create({ overwrite: true });
  file.write(text);
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { dialogTitle: 'Save your Hearth backup' });
}

export async function handleMessage(event) {
  let msg;
  try { msg = JSON.parse(event.nativeEvent.data); } catch { return; }
  try {
    switch (msg.type) {
      case 'haptic':
        if (msg.payload === 'success') await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        else await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        break;
      case 'saveFile': await saveFile(msg.payload); break;
      case 'scheduleAlerts': await scheduleAlerts(msg.payload); break;
      case 'setWidget': break; // home-screen widget: planned (Swift widget target), see BUILD-NOTE.md
    }
  } catch (e) {
    console.warn('Hearth bridge', msg.type, e);
  }
}
