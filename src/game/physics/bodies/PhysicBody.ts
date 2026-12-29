export abstract class PhysicBody {
    public uuid: string = '';

    public static: boolean = false;

    public preStep(dt: number): void {}

    public abstract update(dt: number): Float32Array;
}
