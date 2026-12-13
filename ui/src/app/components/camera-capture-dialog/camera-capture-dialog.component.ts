import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-camera-capture-dialog',
  standalone: true,
  imports: [MatDialogModule, MatButtonModule, MatIconModule],
  templateUrl: './camera-capture-dialog.component.html',
  styleUrls: ['./camera-capture-dialog.component.css']
})
export class CameraCaptureDialogComponent implements OnInit, OnDestroy {
  @ViewChild('video', { static: true }) video!: ElementRef<HTMLVideoElement>;

  error = '';
  ready = false;
  private stream: MediaStream | null = null;

  constructor(private dialogRef: MatDialogRef<CameraCaptureDialogComponent, File | undefined>) { }

  static isSupported(): boolean {
    return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  }

  async ngOnInit(): Promise<void> {
    if (!CameraCaptureDialogComponent.isSupported()) {
      this.error = 'Camera is not available in this browser.';
      return;
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false
      });
      const el = this.video.nativeElement;
      el.srcObject = this.stream;
      await el.play();
      this.ready = true;
    } catch (err) {
      console.error('Camera error:', err);
      this.error = 'Could not access the camera. Check your browser permissions.';
    }
  }

  ngOnDestroy(): void {
    this.stopStream();
  }

  capture(): void {
    const el = this.video.nativeElement;
    if (!el.videoWidth || !el.videoHeight) {
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = el.videoWidth;
    canvas.height = el.videoHeight;
    canvas.getContext('2d')?.drawImage(el, 0, 0);
    canvas.toBlob(blob => {
      if (!blob) {
        this.error = 'Could not capture the photo. Please try again.';
        return;
      }
      const file = new File([blob], `photo-${Date.now()}.jpg`, { type: 'image/jpeg' });
      this.stopStream();
      this.dialogRef.close(file);
    }, 'image/jpeg', 0.9);
  }

  cancel(): void {
    this.stopStream();
    this.dialogRef.close(undefined);
  }

  private stopStream(): void {
    this.stream?.getTracks().forEach(t => t.stop());
    this.stream = null;
  }
}
