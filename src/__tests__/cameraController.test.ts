import { describe, expect, it } from 'vitest';
import type { Container } from 'pixi.js';
import { CameraController } from '../game/CameraController';

function makeMockContainer(): Container {
  return {
    scale: { set: () => undefined },
    position: { set: () => undefined },
  } as unknown as Container;
}

describe('CameraController pinch-to-zoom', () => {
  it('zooms in on pinch spread and zooms out on pinch close', () => {
    const cam = new CameraController(makeMockContainer());
    cam.setViewport(844, 390);
    const startZoom = cam.getTargetZoom();

    cam.onPinchStart(422, 195, 100);
    cam.onPinchMove(422, 195, 180);
    expect(cam.getTargetZoom()).toBeCloseTo(startZoom * 1.8, 5);

    cam.onPinchMove(422, 195, 90);
    expect(cam.getTargetZoom()).toBeCloseTo(startZoom * 0.9, 5);
  });

  it('clamps zoom safely within min and max bounds', () => {
    const cam = new CameraController(makeMockContainer());
    cam.setViewport(844, 390);

    cam.onPinchStart(422, 195, 100);
    for (let i = 0; i < 6; i++) {
      cam.onPinchMove(422, 195, 200);
      cam.onPinchStart(422, 195, 100);
    }
    expect(cam.getTargetZoom()).toBe(CameraController.MAX_ZOOM);

    for (let i = 0; i < 10; i++) {
      cam.onPinchMove(422, 195, 50);
      cam.onPinchStart(422, 195, 100);
    }
    expect(cam.getTargetZoom()).toBe(CameraController.MIN_ZOOM);
  });

  it('keeps the world point under the pinch midpoint anchored while zooming', () => {
    const cam = new CameraController(makeMockContainer());
    cam.setViewport(1000, 600);
    cam.focusOnWorld(0, 0, 1.0);
    const midX = 700;
    const midY = 200;

    const before = cam.getTargetOffset();
    const wxBefore = (midX - 500) / cam.getTargetZoom() - before.x;
    const wyBefore = (midY - 300) / cam.getTargetZoom() - before.y;

    cam.onPinchStart(midX, midY, 120);
    cam.onPinchMove(midX, midY, 180);

    const after = cam.getTargetOffset();
    const wxAfter = (midX - 500) / cam.getTargetZoom() - after.x;
    const wyAfter = (midY - 300) / cam.getTargetZoom() - after.y;

    expect(wxAfter).toBeCloseTo(wxBefore, 5);
    expect(wyAfter).toBeCloseTo(wyBefore, 5);
  });

  it('suppresses accidental taps during and immediately after a pinch gesture', () => {
    const cam = new CameraController(makeMockContainer());
    cam.setViewport(844, 390);

    cam.onPointerDown(200, 200);
    cam.onPinchStart(300, 200, 150);
    expect(cam.isPinching()).toBe(true);
    expect(cam.onPointerUp()).toBe(false);

    cam.onPinchEnd(220, 200);
    expect(cam.isPinching()).toBe(false);
    expect(cam.wasRecentPinch()).toBe(true);
    expect(cam.onPointerUp()).toBe(false);
  });
});
