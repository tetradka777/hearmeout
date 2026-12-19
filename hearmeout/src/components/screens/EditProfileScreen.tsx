'use client';

import { useCallback, useRef, useState, type FormEvent } from 'react';
import type { Device } from '@/lib/types';
import { useApp } from '@/lib/AppContext';
import { userAvatarStyle } from '@/lib/format';
import { AvatarViewer } from '../ui/AvatarViewer';
import { Initial } from '../ui/Initial';

export function EditProfileScreen(_props: { device: Device }) {
  const { state, me } = useApp();
  return state.activeScreen === 'editProfile' && me ? <Editor key={me.id} /> : null;
}

function Editor() {
  const { t, me, updateProfileName, updateProfileHandle, showScreen, goBack, showToast } = useApp();
  const [photo, setPhoto] = useState(false);
  const closePhoto = useCallback(() => setPhoto(false), []);
  const [saving, setSaving] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  if (!me) return null;
  const handle = me.handle.replace(/^@/, '');
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const data = new FormData(event.currentTarget);
    const name = String(data.get('name')).trim();
    const username = String(data.get('handle')).trim().replace(/^@/, '');
    if (name.length < 2) return showToast(t('profile.nameLengthError'));
    if (username.length < 3) return showToast(t('profile.handleLengthError'));
    setSaving(true);
    let changingHandle = false;
    try {
      if (name !== me.name && !await updateProfileName(name)) return;
      changingHandle = true;
      if (username !== handle && !await updateProfileHandle(username)) return;
      if (form.current) goBack('profile');
    } catch {
      showToast(t(changingHandle ? 'profile.handleSaveFailed' : 'profile.nameSaveFailed'));
    } finally {
      setSaving(false);
    }
  };

  return <form id="edit71" ref={form} onSubmit={save} aria-busy={saving}>
    <h1>{t('profile.editBtn')}</h1>
    <button className="portrait71" type="button" onClick={() => setPhoto(true)} disabled={saving}>
      <span className="avt" style={{ ...userAvatarStyle(me), backgroundSize: 'cover' }}>{!me.avatarUrl && <Initial name={me.name} />}</span>
      {t('profile.changePhoto')}
    </button>
    <fieldset disabled={saving}>
      <label>{t('profile.displayName')}<input name="name" id="pname" maxLength={24} defaultValue={me.name} /></label>
      <label>{t('friends.handleLabel')}<input name="handle" id="phandle" maxLength={20} autoCapitalize="none" spellCheck={false} defaultValue={handle} /></label>
    </fieldset>
    <div className="editLinks71">
      <button type="button" disabled={saving} onClick={() => showScreen('profileSettings')}>{t('sound.soundtrack')}<i className="ic ic-chev" aria-hidden="true" /></button>
      <a href={'/u/' + encodeURIComponent(handle)} target="_blank" rel="noreferrer">{t('profile.previewPublicPage')}<i className="ic ic-chev" aria-hidden="true" /></a>
    </div>
    {photo && <AvatarViewer onClose={closePhoto} />}
  </form>;
}
