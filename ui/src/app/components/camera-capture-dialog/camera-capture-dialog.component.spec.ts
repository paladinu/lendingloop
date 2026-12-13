import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialogRef } from '@angular/material/dialog';
import { CameraCaptureDialogComponent } from './camera-capture-dialog.component';

describe('CameraCaptureDialogComponent', () => {
  let fixture: ComponentFixture<CameraCaptureDialogComponent>;
  let component: CameraCaptureDialogComponent;
  let dialogRef: { close: jest.Mock };
  const stop = jest.fn();

  beforeEach(async () => {
    dialogRef = { close: jest.fn() };
    stop.mockClear();
    await TestBed.configureTestingModule({
      imports: [CameraCaptureDialogComponent],
      providers: [{ provide: MatDialogRef, useValue: dialogRef }]
    }).compileComponents();
  });

  function create(): void {
    fixture = TestBed.createComponent(CameraCaptureDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  afterEach(() => {
    delete (navigator as any).mediaDevices;
  });

  it('shows an error when the camera API is missing', async () => {
    Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true });
    create();
    await fixture.whenStable();
    expect(component.error).toContain('not available');
    expect(component.ready).toBe(false);
  });

  it('shows an error when permission is denied', async () => {
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia: jest.fn().mockRejectedValue(new Error('denied')) },
      configurable: true
    });
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    create();
    await fixture.whenStable();
    expect(component.error).toContain('Could not access');
  });

  it('closes with undefined on cancel', () => {
    Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true });
    create();
    component.cancel();
    expect(dialogRef.close).toHaveBeenCalledWith(undefined);
  });
});
