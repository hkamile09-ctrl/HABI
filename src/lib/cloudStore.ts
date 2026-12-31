import { type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { AutopilotPlan } from '../components/AIAutopilot';
import type { ChannelKit } from '../components/ChannelCreatorStudio';
import type { ChannelAudit } from '../components/ChannelAuditStudio';
import type { VideoScript } from '../components/ShortScriptStudio';
import { db, handleFirestoreError, OperationType } from './firebase';

function safeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  return cleaned || `item-${Date.now()}`;
}

export async function upsertUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}/profile/info`;
  const ref = doc(db, 'users', user.uid, 'profile', 'info');
  let exists = false;
  try {
    const existing = await getDoc(ref);
    exists = existing.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  const rawPhoto = (user.photoURL ?? '').slice(0, 500);
  const safePhoto = rawPhoto.startsWith('https://') ? rawPhoto : '';
  const payload = {
    ownerId: user.uid,
    displayName: (user.displayName ?? 'Utilisateur').slice(0, 120),
    email: (user.email ?? '').slice(0, 160),
    photoURL: safePhoto,
    updatedAt: serverTimestamp(),
  };

  try {
    if (!exists) {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    } else {
      await updateDoc(ref, {
        displayName: payload.displayName,
        email: payload.email,
        photoURL: payload.photoURL,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function loadAllUserData(uid: string): Promise<{
  kits: ChannelKit[];
  plans: AutopilotPlan[];
  audits: ChannelAudit[];
  scripts: VideoScript[];
}> {
  const fetchCollection = async <T>(name: string): Promise<T[]> => {
    const path = `users/${uid}/${name}`;
    try {
      const q = query(
        collection(db, 'users', uid, name),
        where('ownerId', '==', uid),
        limit(25)
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => d.data() as T);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  };

  const [kitsRaw, plansRaw, auditsRaw, scriptsRaw] = await Promise.all([
    fetchCollection<ChannelKit & { createdAtIso?: string }>('channelKits'),
    fetchCollection<AutopilotPlan & { createdAtIso?: string }>('autopilotPlans'),
    fetchCollection<ChannelAudit & { createdAtIso?: string }>('audits'),
    fetchCollection<VideoScript & { createdAtIso?: string }>('scripts'),
  ]);

  const byNewest = <T extends { createdAtIso?: string; createdAt?: string }>(items: T[]) =>
    [...items].sort((a, b) =>
      String(b.createdAtIso ?? b.createdAt ?? '').localeCompare(
        String(a.createdAtIso ?? a.createdAt ?? '')
      )
    );

  return {
    kits: byNewest(kitsRaw).map((k) => ({ ...k, createdAt: k.createdAtIso ?? k.createdAt })),
    plans: byNewest(plansRaw).map((p) => ({
      ...p,
      durationDays: p.durationDays === 14 ? 14 : 30,
      createdAt: p.createdAtIso ?? p.createdAt,
    })),
    audits: byNewest(auditsRaw).map((a) => ({ ...a, createdAt: a.createdAtIso ?? a.createdAt })),
    scripts: byNewest(scriptsRaw).map((s) => ({ ...s, createdAt: s.createdAtIso ?? s.createdAt })),
  };
}

export async function saveChannelKitCloud(uid: string, kit: ChannelKit): Promise<void> {
  const id = safeId(kit.id);
  const path = `users/${uid}/channelKits/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'channelKits', id), {
      id,
      ownerId: uid,
      niche: kit.niche.slice(0, 300),
      region: kit.region.slice(0, 120),
      tone: kit.tone,
      networks: kit.networks.slice(0, 6),
      selectedNameIndex: Math.round(Math.max(0, Math.min(20, kit.selectedNameIndex))),
      tagline: kit.tagline.slice(0, 300),
      positioningSummary: kit.positioningSummary.slice(0, 1200),
      nameIdeas: kit.nameIdeas.slice(0, 10),
      platformBios: kit.platformBios.slice(0, 6),
      seoKeywords: kit.seoKeywords.slice(0, 25),
      channelTags: kit.channelTags.slice(0, 30),
      hashtags: kit.hashtags.slice(0, 25),
      contentPillars: kit.contentPillars.slice(0, 6),
      visualDirection: {
        palette: (kit.visualDirection?.palette ?? '').slice(0, 200),
        avatarIdea: (kit.visualDirection?.avatarIdea ?? '').slice(0, 240),
        bannerIdea: (kit.visualDirection?.bannerIdea ?? '').slice(0, 240),
      },
      launchChecklist: kit.launchChecklist.slice(0, 15),
      completedChecks: kit.completedChecks.slice(0, 15),
      createdAtIso: kit.createdAt.slice(0, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateChannelKitSelectionCloud(
  uid: string,
  kitId: string,
  selectedNameIndex: number
): Promise<void> {
  const id = safeId(kitId);
  const path = `users/${uid}/channelKits/${id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'channelKits', id), {
      selectedNameIndex: Math.round(Math.max(0, Math.min(20, selectedNameIndex))),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateChannelKitChecksCloud(
  uid: string,
  kitId: string,
  completedChecks: number[]
): Promise<void> {
  const id = safeId(kitId);
  const path = `users/${uid}/channelKits/${id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'channelKits', id), {
      completedChecks: completedChecks.slice(0, 15),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteChannelKitCloud(uid: string, kitId: string): Promise<void> {
  const id = safeId(kitId);
  const path = `users/${uid}/channelKits/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'channelKits', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveAutopilotPlanCloud(uid: string, plan: AutopilotPlan): Promise<void> {
  const id = safeId(plan.id);
  const path = `users/${uid}/autopilotPlans/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'autopilotPlans', id), {
      id,
      ownerId: uid,
      topic: plan.topic.slice(0, 300),
      handle: plan.handle.slice(0, 120),
      durationDays: plan.durationDays === 14 ? 14 : 30,
      objective: plan.objective,
      title: plan.title.slice(0, 240),
      positioning: plan.positioning.slice(0, 1200),
      optimizedBio: plan.optimizedBio.slice(0, 1000),
      pinnedComment: plan.pinnedComment.slice(0, 800),
      recommendedIntensity: Math.max(0, Math.min(200, plan.recommendedIntensity)),
      allocations: plan.allocations.slice(0, 6),
      calendar: plan.calendar.slice(0, 35),
      engagementRoutines: plan.engagementRoutines.slice(0, 12),
      completedIndices: plan.completedIndices.slice(0, 35),
      createdAtIso: plan.createdAt.slice(0, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateAutopilotChecksCloud(
  uid: string,
  planId: string,
  completedIndices: number[]
): Promise<void> {
  const id = safeId(planId);
  const path = `users/${uid}/autopilotPlans/${id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'autopilotPlans', id), {
      completedIndices: completedIndices.slice(0, 35),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteAutopilotPlanCloud(uid: string, planId: string): Promise<void> {
  const id = safeId(planId);
  const path = `users/${uid}/autopilotPlans/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'autopilotPlans', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveAuditCloud(uid: string, audit: ChannelAudit): Promise<void> {
  const id = safeId(audit.id);
  const path = `users/${uid}/audits/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'audits', id), {
      id,
      ownerId: uid,
      handleOrName: audit.handleOrName.slice(0, 160),
      networkId: audit.networkId,
      topic: audit.topic.slice(0, 300),
      currentBio: audit.currentBio.slice(0, 600),
      score: Math.round(Math.max(0, Math.min(100, audit.score))),
      summary: audit.summary.slice(0, 1200),
      strengths: audit.strengths.slice(0, 10),
      issues: audit.issues.slice(0, 10),
      rewrittenBio: audit.rewrittenBio.slice(0, 1000),
      quickWins: audit.quickWins.slice(0, 10),
      contentAngles: audit.contentAngles.slice(0, 10),
      createdAtIso: audit.createdAt.slice(0, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteAuditCloud(uid: string, auditId: string): Promise<void> {
  const id = safeId(auditId);
  const path = `users/${uid}/audits/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'audits', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveScriptCloud(uid: string, script: VideoScript): Promise<void> {
  const id = safeId(script.id);
  const path = `users/${uid}/scripts/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'scripts', id), {
      id,
      ownerId: uid,
      topic: script.topic.slice(0, 300),
      networkId: script.networkId,
      durationSec: script.durationSec,
      tone: script.tone,
      title: script.title.slice(0, 200),
      hook: script.hook.slice(0, 400),
      beats: script.beats.slice(0, 12),
      cta: script.cta.slice(0, 300),
      caption: script.caption.slice(0, 1000),
      hashtags: script.hashtags.slice(0, 400),
      filmingTips: script.filmingTips.slice(0, 10),
      createdAtIso: script.createdAt.slice(0, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteScriptCloud(uid: string, scriptId: string): Promise<void> {
  const id = safeId(scriptId);
  const path = `users/${uid}/scripts/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'scripts', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
