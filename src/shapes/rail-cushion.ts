import { Constants, ShadowCategory } from '../constants';
import { Matrix4, mmult4, createRotationMatrixZ } from '../geometry/vector3d';
import { Viewport } from '../viewport';
import { Polyline } from '../geometry/polyline';
import { IShape, ShadowFilter } from './shape';
import { Geometry } from '../geometry/geometry';

const { tan } = Math;

export interface RailCushionParams {
  length?: number;
  width?: number;
  radius?: number;
  clone?: RailCushion;
}

export class RailCushion implements IShape {
  
  public readonly isStatic = true;
  public readonly visible = true;
  public readonly geometry: Geometry;
  public readonly canCastShadow = true;
  public readonly shadowFilter: ShadowFilter = {
    category: ShadowCategory.CUSHION,
    // mask: ShadowCategory.CUE | ShadowCategory.BALL
    mask: ShadowCategory.CUE
  };
  /** Object Coordinate System, relative to the pool table */
  public readonly ocs: Matrix4 = {
    m00: 1, m01: 0, m02: 0, m03: 0,
    m10: 0, m11: 1, m12: 0, m13: 0,
    m20: 0, m21: 0, m22: 1, m23: 0,
    m30: 0, m31: 0, m32: 0, m33: 1
  };

  public readonly polyline: Polyline;
  public readonly boundary: Path2D;
  public readonly modified = false;  

  constructor(public readonly params: RailCushionParams) {
    if (!params.clone) {
      // Filleted rail cushion segment
      // const cushionRadius = this.cushionWidth * 2;  // < approx. max. 3 times the cusion width to prevent error
      const chamferLen = params.width * Constants.SQRT_2;
      const chamferLineLen = params.radius / tan(3 * Constants.PI / 8);
      this.polyline = new Polyline(0, 0)
        .lineTo(params.length, 0)
        .lineTo(params.length - (chamferLen - chamferLineLen) * Constants.SQRT_2 / 2, (chamferLen - chamferLineLen) * Constants.SQRT_2 / 2)
        .arcTo(params.length - params.width - chamferLineLen, params.width)
        .lineTo(params.width + chamferLineLen, params.width)
        .arcTo(params.width - chamferLineLen * Constants.SQRT_2 / 2, params.width - chamferLineLen * Constants.SQRT_2 / 2);
      this.boundary = this.polyline.toPath2D();
      // Create solid polygon (since rail cushions can receive shadows)
      console.log('Creating rail cushion geometry');
      this.geometry = Geometry.fromVertices(this.polyline.p);
      console.log('Rail cushion geometry:', this.geometry);
    } else if (params.clone) {
      // Shared local polyline and boundary objects
      this.polyline = params.clone.polyline;
      this.boundary = params.clone.boundary;
      this.geometry = params.clone.geometry;
      this.ocs = { ...params.clone.ocs };
    }
  }

  public moveTo(x: number, y: number, z = 0): RailCushion {
    this.ocs.m30 = x;
    this.ocs.m31 = y;
    this.ocs.m32 = z;
    return this;
  }

  public rotateZ(angle: number): RailCushion {
    const T = createRotationMatrixZ(angle);
    const OCS0: Matrix4 = { ...this.ocs, m30: 0, m31: 0, m33: 0 };
    const OCS1 = mmult4(OCS0, T);
    this.ocs.m00 = OCS1.m00;
    this.ocs.m01 = OCS1.m01;
    this.ocs.m10 = OCS1.m10;
    this.ocs.m11 = OCS1.m11;
    return this;
  }

  /** Returns a semi-shallow clone of this object */
  public clone(): RailCushion {
    return new RailCushion({ clone: this });
  }

  public render(vp: Viewport): void {
    const ctx = vp.context;
    // Layered green upholstery with a restrained bevel highlight.
    const rail = ctx.createLinearGradient(0, 0, 0, Math.max(1, this.params.width || 1));
    rail.addColorStop(0, '#087d2c');
    rail.addColorStop(0.18, '#15963a');
    rail.addColorStop(0.52, '#08752a');
    rail.addColorStop(0.82, '#04551e');
    rail.addColorStop(1, '#023b16');
    ctx.beginPath();
    ctx.fillStyle = rail;
    ctx.fill(this.boundary);
    ctx.strokeStyle = 'rgba(72, 190, 104, .22)';
    ctx.lineWidth = 2;
    ctx.stroke(this.boundary);
  }
}
