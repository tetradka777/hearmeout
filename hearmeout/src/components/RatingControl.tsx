'use client';
import { fmt1 } from '@/lib/numberFormat';
import { adjustRating } from '@/lib/ratingInput';
import { StarSlider } from './redesign/Stars';
import styles from './RatingControl.module.css';

export function RatingControl({ value, onChange, disabled = false }: { value: number; onChange: (value: number) => void; disabled?: boolean }) {
  return <div className={styles.control}>
    <div className={styles.readout} aria-hidden="true"><strong>{value > 0 ? fmt1(value) : '–'}</strong><span> / 5</span></div>
    <div className={styles.row}>
      <button type="button" className={styles.step} aria-label="Decrease rating by 0.1" disabled={disabled || value <= 0.1} onClick={() => onChange(adjustRating(value, -1))}>−</button>
      <StarSlider value={value} onChange={onChange} size={26} disabled={disabled} />
      <button type="button" className={styles.step} aria-label="Increase rating by 0.1" disabled={disabled || value >= 5} onClick={() => onChange(adjustRating(value, 1))}>+</button>
    </div>
    <p className={styles.hint}>Slide across the stars or use − / + to fine-tune by 0.1.</p>
  </div>;
}