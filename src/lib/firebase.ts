import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  setDoc,
  getDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  type Timestamp
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleAuthProvider = new GoogleAuthProvider();

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);
export const logOut = () => signOut(auth);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email
        })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Validate Firestore connectivity on boot
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function makeSafeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 96);
}

// ==================== TYPED FIRESTORE HELPERS ====================

export async function syncUserProfile(): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) return;
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    const displayName = (user.displayName || user.email.split('@')[0] || 'Operator').slice(0, 120);
    const photoURL = (user.photoURL || '').slice(0, 512);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email: user.email.slice(0, 254),
        photoURL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } else {
      await updateDoc(ref, {
        displayName,
        email: user.email.slice(0, 254),
        photoURL,
        updatedAt: serverTimestamp()
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface CloudResearchRun {
  id: string;
  ownerId: string;
  query: string;
  mode: 'search' | 'deep_research';
  status: 'running' | 'completed' | 'failed';
  reportMarkdown: string;
  citationCount: number;
  createdAt?: Timestamp;
}

export async function saveResearchRunToCloud(input: {
  query: string;
  mode: 'search' | 'deep_research';
  reportMarkdown: string;
  citationCount: number;
}): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in with Google to save research runs.');
  const id = makeSafeDocId('res');
  const path = `researchRuns/${id}`;
  try {
    await setDoc(doc(db, 'researchRuns', id), {
      ownerId: uid,
      query: input.query.trim().slice(0, 1000) || 'Research query',
      mode: input.mode,
      status: 'completed',
      reportMarkdown: input.reportMarkdown.slice(0, 32000),
      citationCount: Math.max(0, Math.min(200, Math.round(input.citationCount))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listUserResearchRuns(): Promise<CloudResearchRun[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = 'researchRuns';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(12)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CloudResearchRun, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface CloudChatThread {
  id: string;
  ownerId: string;
  title: string;
  rolePersona: string;
  systemPrompt: string;
  modelId: 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite' | 'gemini-4-neon' | 'gemini-4-carbon';
  turnCount: number;
  lastMessagePreview: string;
}

export interface CloudChatMessage {
  id: string;
  ownerId: string;
  threadId: string;
  role: 'user' | 'model';
  content: string;
  modelUsed: string;
}

export async function createCloudChatThread(input: {
  title: string;
  rolePersona: string;
  systemPrompt: string;
  modelId: CloudChatThread['modelId'];
}): Promise<CloudChatThread> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in with Google to persist chat threads.');
  const id = makeSafeDocId('thr');
  const path = `chatThreads/${id}`;
  const docData = {
    ownerId: uid,
    title: input.title.trim().slice(0, 140) || 'Sovereign Session',
    rolePersona: input.rolePersona.trim().slice(0, 80) || 'Systems Architect',
    systemPrompt: input.systemPrompt.trim().slice(0, 2000) || 'You are a concise systems architect.',
    modelId: input.modelId,
    turnCount: 0,
    lastMessagePreview: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };
  try {
    await setDoc(doc(db, 'chatThreads', id), docData);
    return {
      id,
      ownerId: uid,
      title: docData.title,
      rolePersona: docData.rolePersona,
      systemPrompt: docData.systemPrompt,
      modelId: docData.modelId,
      turnCount: 0,
      lastMessagePreview: ''
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listUserChatThreads(): Promise<CloudChatThread[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = 'chatThreads';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(15)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CloudChatThread, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function appendCloudChatMessage(input: {
  threadId: string;
  role: 'user' | 'model';
  content: string;
  modelUsed: string;
  nextTurnCount: number;
}): Promise<CloudChatMessage> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in with Google to save messages.');
  const msgId = makeSafeDocId('msg');
  const msgPath = `chatThreads/${input.threadId}/messages/${msgId}`;
  const threadPath = `chatThreads/${input.threadId}`;
  const cleanContent = input.content.trim().slice(0, 16000) || '(empty)';
  try {
    await setDoc(doc(db, 'chatThreads', input.threadId, 'messages', msgId), {
      ownerId: uid,
      threadId: input.threadId,
      role: input.role,
      content: cleanContent,
      modelUsed: input.modelUsed.slice(0, 64),
      createdAt: serverTimestamp()
    });
    await updateDoc(doc(db, 'chatThreads', input.threadId), {
      turnCount: Math.max(0, Math.min(10000, input.nextTurnCount)),
      lastMessagePreview: cleanContent.slice(0, 280),
      updatedAt: serverTimestamp()
    });
    return {
      id: msgId,
      ownerId: uid,
      threadId: input.threadId,
      role: input.role,
      content: cleanContent,
      modelUsed: input.modelUsed
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, msgPath || threadPath);
  }
}

export async function loadCloudChatMessages(threadId: string): Promise<CloudChatMessage[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = `chatThreads/${threadId}/messages`;
  try {
    const q = query(
      collection(db, 'chatThreads', threadId, 'messages'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'asc'),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CloudChatMessage, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteCloudChatThread(threadId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const path = `chatThreads/${threadId}`;
  try {
    await deleteDoc(doc(db, 'chatThreads', threadId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveHermesMemoryToCloud(memoryMd: string, userMd: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in with Google to sync Hermes memory.');
  const path = `hermesMemories/${uid}`;
  const ref = doc(db, 'hermesMemories', uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        memoryMd: memoryMd.slice(0, 1200),
        userMd: userMd.slice(0, 800),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } else {
      await updateDoc(ref, {
        memoryMd: memoryMd.slice(0, 1200),
        userMd: userMd.slice(0, 800),
        updatedAt: serverTimestamp()
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadHermesMemoryFromCloud(): Promise<{ memoryMd: string; userMd: string } | null> {
  const uid = auth.currentUser?.uid;
  if (!uid) return null;
  const path = `hermesMemories/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'hermesMemories', uid));
    if (!snap.exists()) return null;
    const data = snap.data() as { memoryMd?: string; userMd?: string };
    return {
      memoryMd: data.memoryMd || '',
      userMd: data.userMd || ''
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export interface CloudCreativeAsset {
  id: string;
  ownerId: string;
  assetType: 'svg' | 'video_prompt' | 'genie_preset' | 'hyperframe';
  title: string;
  prompt: string;
  payloadText: string;
  aspectRatio: '16:9' | '9:16' | '1:1';
}

export async function saveCreativeAssetToCloud(input: {
  assetType: CloudCreativeAsset['assetType'];
  title: string;
  prompt: string;
  payloadText: string;
  aspectRatio: CloudCreativeAsset['aspectRatio'];
}): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in with Google to save creative assets.');
  const id = makeSafeDocId('ast');
  const path = `creativeAssets/${id}`;
  try {
    await setDoc(doc(db, 'creativeAssets', id), {
      ownerId: uid,
      assetType: input.assetType,
      title: input.title.trim().slice(0, 140) || 'Untitled Asset',
      prompt: input.prompt.trim().slice(0, 1200) || 'Prompt',
      payloadText: input.payloadText.slice(0, 64000),
      aspectRatio: input.aspectRatio,
      createdAt: serverTimestamp()
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listUserCreativeAssets(): Promise<CloudCreativeAsset[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = 'creativeAssets';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(15)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CloudCreativeAsset, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteCloudCreativeAsset(assetId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const path = `creativeAssets/${assetId}`;
  try {
    await deleteDoc(doc(db, 'creativeAssets', assetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
