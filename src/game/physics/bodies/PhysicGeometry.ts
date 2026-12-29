import {PhysicBody} from "./PhysicBody";
import {IPhysicGeometryData} from "../../interfaces/physic/IPhysicGeometryData";

export class PhysicGeometry extends PhysicBody {
    private world: Ammo.btDiscreteDynamicsWorld;

    private body: Ammo.btRigidBody;

    private staticUpdates = new Float32Array([0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]);

    constructor(uuid: string, world: Ammo.btDiscreteDynamicsWorld, data: IPhysicGeometryData) {
        super();

        this.uuid = uuid;
        this.world = world;
        this.static = true;

        const triangleMesh = new Ammo.btTriangleMesh();

        const positions = data.positions;
        const indices = data.indices;

        for (let i = 0; i < indices.length; i += 3) {
            const i0 = indices[i] * 3;
            const i1 = indices[i + 1] * 3;
            const i2 = indices[i + 2] * 3;

            const vertex0 = new Ammo.btVector3(positions[i0], positions[i0 + 1], positions[i0 + 2]);
            const vertex1 = new Ammo.btVector3(positions[i1], positions[i1 + 1], positions[i1 + 2]);
            const vertex2 = new Ammo.btVector3(positions[i2], positions[i2 + 1], positions[i2 + 2]);

            triangleMesh.addTriangle(vertex0, vertex1, vertex2, true);
        }

        const shape = new Ammo.btBvhTriangleMeshShape(triangleMesh, true, true);
        const transform = new Ammo.btTransform();
        transform.setIdentity();
        transform.setOrigin(new Ammo.btVector3(0, 0, 0));
        transform.setRotation(new Ammo.btQuaternion(0, 0, 0, 1));

        const motionState = new Ammo.btDefaultMotionState(transform);
        const rbInfo = new Ammo.btRigidBodyConstructionInfo(0, motionState, shape, new Ammo.btVector3(0, 0, 0));

        this.body = new Ammo.btRigidBody(rbInfo);

        if (data.friction !== undefined) {
            this.body.setFriction(data.friction);
        }

        this.world.addRigidBody(this.body);
    }

    public update(dt: number): Float32Array {
        return this.staticUpdates;
    }
}
