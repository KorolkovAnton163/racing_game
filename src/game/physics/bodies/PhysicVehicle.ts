import {PhysicBody} from "./PhysicBody";
import {
    IVehicleData,
    WHEEL_BACK_LEFT,
    WHEEL_BACK_RIGHT,
    WHEEL_FRONT_LEFT,
    WHEEL_FRONT_RIGHT
} from "../../interfaces/physic/IVehicleData";
import {DISABLE_DEACTIVATION} from "../../consts/physics";

export class PhysicVehicle extends PhysicBody {
    private readonly world: Ammo.btDiscreteDynamicsWorld;

    private data: IVehicleData;

    private readonly geometry: Ammo.btBoxShape;

    private readonly body: Ammo.btRigidBody;

    private readonly transform: Ammo.btTransform;

    private readonly motionState: Ammo.btDefaultMotionState;

    private readonly localInertia: Ammo.btVector3;

    private readonly tuning: Ammo.btVehicleTuning;

    private readonly rayCaster: Ammo.btDefaultVehicleRaycaster;

    private readonly vehicle: Ammo.btRaycastVehicle;

    private readonly wheelDirectionCS0 = new Ammo.btVector3(0, -1, 0);

    private readonly wheelAxleCS = new Ammo.btVector3(-1, 0, 0);

    // private readonly finalDrive = 3.1;
    private readonly finalDrive = 4.2;

    private gearShiftTimer = 0;

    private readonly GEAR_SHIFT_DURATION = 0.15; // 150мс провал тяги

    private readonly AIR_DENSITY = 1.225; // кг/м³

    // первые 3 знаечния позиция x,y,z, остальные 4 вращение (quaternion)
    // 0-6 - автомобиль,
    // 7-13 - переднее левое колесо
    // 14-20 - переднее правое колесо
    // 21-27 - заднее левое колесо
    // 28-34 - заднее правое колесо
    // 35 - скорость
    // 36 - обороты двигателя
    // 37 - передача
    private updates = new Float32Array([
        0.0, 0.0, 0.0, 0.0, 0.0,
        0.0, 0.0, 0.0, 0.0, 0.0,
        0.0, 0.0, 0.0, 0.0, 0.0,
        0.0, 0.0, 0.0, 0.0, 0.0,
        0.0, 0.0, 0.0, 0.0, 0.0,
        0.0, 0.0, 0.0, 0.0, 0.0,
        0.0, 0.0, 0.0, 0.0, 0.0,
        0.0, 0.0, 0.0,
    ]);

    private steeringIncrement = 0.015; //скорость поворота колес //0.04

    private readonly STEERING_MIN_ANGLE_FACTOR = 0.25;

    private readonly STEERING_SPEED_FOR_MIN_ANGLE = 120;

    private readonly STEERING_RETURN_RATE_MULTIPLIER = 1.5;

    private readonly STEERING_MAX_LATERAL_ACCELERATION = 8.5;

    private readonly UNDERSTEER_RATE_REDUCTION = 0.7;

    private readonly COUNTERSTEER_RATE_INCREASE = 0.5;

    private engineForce = 0; //можно ограничивать и регулировать набор скорости

    private vehicleSteering = 0; //поворот колес

    private breakingForce = 0; //сыла торможения

    private currentGear = 0; //текущая передача

    private rpm = 600; //обороты двигателя

    private forceWheelRadius = 0; //радиус ведущих колес

    private actions: Record<string, boolean> = {};

    private lateralAcceleration = 0;

    private previousLinearVelocity = { x: 0, y: 0, z: 0 };

    private hasPreviousLinearVelocity = false;

    constructor(uuid: string, world: Ammo.btDiscreteDynamicsWorld, data: IVehicleData) {
        super();

        this.uuid = uuid;

        this.world = world;

        this.data = data;

        this.updateWheelRadius()

        this.geometry = new Ammo.btBoxShape(new Ammo.btVector3(
            this.data.chassisWidth * 0.5,
            this.data.chassisHeight * 0.5,
            this.data.chassisLength * 0.5
        ));

        this.transform = new Ammo.btTransform();

        this.transform.setIdentity();
        this.transform.setOrigin(new Ammo.btVector3(this.data.position.x, this.data.position.y, this.data.position.z));
        this.transform.setRotation(new Ammo.btQuaternion(this.data.quaternion.x, this.data.quaternion.y, this.data.quaternion.z, this.data.quaternion.w));

        this.motionState = new Ammo.btDefaultMotionState(this.transform);
        this.localInertia = new Ammo.btVector3(0, 0, 0);

        this.geometry.calculateLocalInertia(data.massVehicle, this.localInertia);

        this.body = new Ammo.btRigidBody(new Ammo.btRigidBodyConstructionInfo(
            this.data.massVehicle,
            this.motionState,
            this.geometry,
            this.localInertia
        ));

        this.body.setActivationState(DISABLE_DEACTIVATION);

        this.world.addRigidBody(this.body);

        this.tuning = new Ammo.btVehicleTuning();
        this.rayCaster = new Ammo.btDefaultVehicleRaycaster(this.world);
        this.vehicle = new Ammo.btRaycastVehicle(this.tuning, this.body, this.rayCaster);

        this.vehicle.setCoordinateSystem(0, 1, 2);

        this.world.addAction(this.vehicle);

        this.createWheel(true, new Ammo.btVector3(data.wheelHalfTrackFront, data.wheelAxisHeightFront, data.wheelAxisPositionFront), data.wheelRadiusFront, data.wheelWidthFront, WHEEL_FRONT_LEFT);
        this.createWheel(true, new Ammo.btVector3(-data.wheelHalfTrackFront, data.wheelAxisHeightFront, data.wheelAxisPositionFront), data.wheelRadiusFront, data.wheelWidthFront, WHEEL_FRONT_RIGHT);
        this.createWheel(false, new Ammo.btVector3(-data.wheelHalfTrackBack, data.wheelAxisHeightBack, data.wheelAxisPositionBack), data.wheelRadiusBack, data.wheelWidthBack, WHEEL_BACK_LEFT);
        this.createWheel(false, new Ammo.btVector3(data.wheelHalfTrackBack, data.wheelAxisHeightBack, data.wheelAxisPositionBack), data.wheelRadiusBack, data.wheelWidthBack, WHEEL_BACK_RIGHT);
    }

    private createWheel(isFront: boolean, pos: Ammo.btVector3, radius: number, width: number, index: number): void {
        const wheelInfo = this.vehicle.addWheel(
            pos,
            this.wheelDirectionCS0,
            this.wheelAxleCS,
            this.data.suspensionRestLength,
            radius,
            this.tuning,
            isFront);

        wheelInfo.set_m_suspensionStiffness(this.data.suspensionStiffness);
        wheelInfo.set_m_wheelsDampingRelaxation(this.data.suspensionDamping);
        wheelInfo.set_m_wheelsDampingCompression(this.data.suspensionCompression);
        wheelInfo.set_m_frictionSlip(this.data.friction);
        wheelInfo.set_m_rollInfluence(this.data.rollInfluence);
    }

    public setAction(actions: Record<string, boolean>): void {
        this.actions = actions;
    }

    public respawn(): void {
        // const wt = this.vehicle.getChassisWorldTransform();
        // const r = wt.getOrigin();
        // const q = wt.getRotation();

        // this.engineForce = 0;
        // this.breakingForce = this.data.MAX_BREAKING_FORCE;
        // this.vehicle.getChassisWorldTransform().setOrigin(r)
        // this.vehicle.getChassisWorldTransform().setRotation(new Ammo.btQuaternion(0, q.y(),0, q.w()));
        const wt = this.vehicle.getChassisWorldTransform();
        const r = wt.getOrigin();
        const q = wt.getRotation();

        this.engineForce = 0;
        this.breakingForce = this.data.MAX_BREAKING_FORCE;
        this.currentGear = 0; // ← сброс передачи
        this.vehicleSteering = 0; // ← сброс руля

        wt.setOrigin(new Ammo.btVector3(r.x(), r.y() + 1.5, r.z())); // чуть выше
        wt.setRotation(new Ammo.btQuaternion(0, q.y(), 0, q.w()));

        this.body.setWorldTransform(wt);
        this.body.setLinearVelocity(new Ammo.btVector3(0, 0, 0));  // ← фикс
        this.body.setAngularVelocity(new Ammo.btVector3(0, 0, 0)); // ← фикс
        this.lateralAcceleration = 0;
        this.previousLinearVelocity = { x: 0, y: 0, z: 0 };
        this.hasPreviousLinearVelocity = false;
        this.body.activate();
    }

    private updateWheelRadius(): void {
        this.forceWheelRadius = (this.data.forceWheels.length === 4)
            ? (this.data.wheelRadiusBack)
            : (this.data.forceWheels.includes(WHEEL_FRONT_LEFT) && this.data.forceWheels.includes(WHEEL_FRONT_RIGHT)
                ? this.data.wheelRadiusFront
                : this.data.wheelRadiusBack
            );
    }

    private rotateVectorByQuaternion(q: Ammo.btQuaternion, x: number, y: number, z: number): { x: number, y: number, z: number } {
        const qx = q.x();
        const qy = q.y();
        const qz = q.z();
        const qw = q.w();

        const tx = 2 * (qy * z - qz * y);
        const ty = 2 * (qz * x - qx * z);
        const tz = 2 * (qx * y - qy * x);

        return {
            x: x + qw * tx + qy * tz - qz * ty,
            y: y + qw * ty + qz * tx - qx * tz,
            z: z + qw * tz + qx * ty - qy * tx,
        };
    }

    private updateLateralAcceleration(dt: number): void {
        const velocity = this.body.getLinearVelocity();
        const rotation = this.vehicle.getChassisWorldTransform().getRotation();
        const right = this.rotateVectorByQuaternion(rotation, 1, 0, 0);
        const x = velocity.x();
        const y = velocity.y();
        const z = velocity.z();

        if (!this.hasPreviousLinearVelocity) {
            this.previousLinearVelocity = { x, y, z };
            this.hasPreviousLinearVelocity = true;
            return;
        }

        const accelerationX = (x - this.previousLinearVelocity.x) / dt;
        const accelerationY = (y - this.previousLinearVelocity.y) / dt;
        const accelerationZ = (z - this.previousLinearVelocity.z) / dt;
        const rawLateralAcceleration = accelerationX * right.x + accelerationY * right.y + accelerationZ * right.z;
        const smoothing = Math.min(dt * 12, 1);

        this.lateralAcceleration += (rawLateralAcceleration - this.lateralAcceleration) * smoothing;
        this.previousLinearVelocity = { x, y, z };
    }

    private moveTowards(value: number, target: number, maxDelta: number): number {
        if (Math.abs(target - value) <= maxDelta) {
            return target;
        }

        return value + Math.sign(target - value) * maxDelta;
    }

    private getMaxSteeringAngle(speed: number): number {
        const speedFactor = Math.min(Math.abs(speed) / this.STEERING_SPEED_FOR_MIN_ANGLE, 1);
        const angleFactor = 1 - (1 - this.STEERING_MIN_ANGLE_FACTOR) * speedFactor * speedFactor;

        return this.data.steeringClamp * angleFactor;
    }

    private calculateRPM(speed: number, gear: number) {
        if (gear === 0 || !this.actions.acceleration) return 800;
        const s = Math.abs(speed);
        const wheelRPM = (s / (2 * Math.PI * this.forceWheelRadius)) * 60;
        return wheelRPM * this.data.gearRatios[gear] * this.finalDrive;
    }

    private updateAutomaticGear(speed: number): number {
        if (!this.actions.acceleration) {
            if (Math.abs(speed) < 1) this.currentGear = 0;
            return 800;
        }

        const s = Math.abs(speed);
        const rpm = this.calculateRPM(s, this.currentGear);

        if (this.currentGear === 0 && s > 1) {
            this.currentGear = 1;
        } else if (rpm > this.data.rpmUpshift && this.currentGear < this.data.gearRatios.length - 1) {
            this.currentGear++;
        } else if (rpm < this.data.rpmDownshift && this.currentGear > 1) {
            this.currentGear--;
        }

        return Math.min(rpm, this.data.rpmUpshift);
    }

    private applyAerodynamicDrag(speedKmh: number): void {
        if (Math.abs(speedKmh) < 1) return;

        // Ammo даёт скорость в км/ч — переводим в м/с
        const speedMs = speedKmh / 3.6;

        const dragForce =
            0.5 *
            this.AIR_DENSITY *
            this.data.dragCoefficient *
            this.data.frontalArea *
            speedMs * speedMs; // v²

        // Направление — всегда против движения
        const sign = speedKmh > 0 ? -1 : 1;

        // Применяем как силу к центру масс тела
        const velocity = this.body.getLinearVelocity();
        const velLen = Math.sqrt(
            velocity.x() ** 2 +
            velocity.y() ** 2 +
            velocity.z() ** 2
        );

        if (velLen < 0.01) return;

        // Нормализуем вектор скорости и умножаем на силу сопротивления
        this.body.applyForce(
            new Ammo.btVector3(
                (velocity.x() / velLen) * dragForce * sign,
                0, // по Y не применяем — гравитация сама разберётся
                (velocity.z() / velLen) * dragForce * sign,
            ),
            new Ammo.btVector3(0, 0, 0) // точка приложения — центр масс
        );
    }

    public preStep(dt: number): void {
        const speed = this.vehicle.getCurrentSpeedKmHour();
        const rs = Number(Math.abs(speed).toFixed(1));
        this.updateLateralAcceleration(dt);

        const steeringRate = this.steeringIncrement * 60;
        const maxSteeringAngle = this.getMaxSteeringAngle(speed);

        this.breakingForce = 0;
        this.engineForce = 0;

        const prevGear = this.currentGear;

        this.rpm = this.updateAutomaticGear(speed);

        if (this.actions.break && rs > 0) {
            this.breakingForce = this.data.MAX_BREAKING_FORCE;
        } else {
            if (this.actions.acceleration) {
                if (speed < -1) {
                    this.breakingForce = this.data.MAX_BREAKING_FORCE;
                } else {
                    this.currentGear === 0 && (this.currentGear = 1);
                    this.engineForce = this.data.MAX_ENGINE_FORCES[this.currentGear];
                }
            }

            if (this.actions.braking) {
                if (speed > 1) {
                    this.breakingForce = this.data.MAX_BREAKING_FORCE;
                } else {
                    this.engineForce = -this.data.MAX_ENGINE_FORCE / 2;
                }
            }

            if (!this.actions.acceleration && !this.actions.braking && rs > 0) {
                this.breakingForce += this.data.MAX_BREAKING_FORCE * dt;
            }
        }

        const steeringInput = this.actions.left ? 1 : this.actions.right ? -1 : 0;
        const targetSteering = steeringInput * maxSteeringAngle;
        const lateralG = Math.min(Math.abs(this.lateralAcceleration) / this.STEERING_MAX_LATERAL_ACCELERATION, 1);
        const steeringDirection = Math.sign(this.vehicleSteering);
        const isIncreasingSteering = steeringInput !== 0 && (steeringDirection === 0 || steeringInput === steeringDirection);

        let steeringRateMultiplier = 1;

        if (steeringInput === 0) {
            steeringRateMultiplier = this.STEERING_RETURN_RATE_MULTIPLIER;
        } else if (isIncreasingSteering) {
            steeringRateMultiplier = 1 - this.UNDERSTEER_RATE_REDUCTION * lateralG;
        } else {
            steeringRateMultiplier = 1 + this.COUNTERSTEER_RATE_INCREASE * lateralG;
        }

        const steeringDelta = steeringRate * dt * steeringRateMultiplier;

        this.vehicleSteering = this.moveTowards(this.vehicleSteering, targetSteering, steeringDelta);

        //Симуляция коробки передач
        // if (prevGear !== this.currentGear) {
        //     this.engineForce = this.data.TRANSMISSION_FORCE;
        //     this.breakingForce = this.data.TRANSMISSION_BREAKING_FORCE;
        // }

        if (prevGear !== 0 && prevGear !== this.currentGear) {
            this.gearShiftTimer = this.GEAR_SHIFT_DURATION;
        }

        if (this.gearShiftTimer > 0) {
            this.gearShiftTimer -= dt;
            this.engineForce = 0; // провал тяги во время переключения
        }

        //поворот колес
        this.vehicle.setSteeringValue(this.vehicleSteering, WHEEL_FRONT_LEFT);
        this.vehicle.setSteeringValue(this.vehicleSteering, WHEEL_FRONT_RIGHT);

        if (rs === 0 && this.engineForce === 0) {
            return;
        }

        //Ограничение скорости
        // if (
        //     (this.actions.acceleration && rs > this.data.maxAccelerationSpeed)
        //     || (this.actions.braking && rs >= this.data.maxBrakingSpeed)
        // ) {
        //     this.engineForce = 0;
        // }

        // газ на колесах
        this.data.forceWheels.forEach((wheel: number) => {
            this.vehicle.applyEngineForce(this.engineForce, wheel);
        });

        //тормаз на колесах
        if (this.actions.break) {
            this.vehicle.setBrake(this.breakingForce, WHEEL_BACK_LEFT);
            this.vehicle.setBrake(this.breakingForce, WHEEL_BACK_RIGHT);
        } else {
            this.vehicle.setBrake(this.breakingForce / 2, WHEEL_FRONT_LEFT);
            this.vehicle.setBrake(this.breakingForce / 2, WHEEL_FRONT_RIGHT);
            this.vehicle.setBrake(this.breakingForce, WHEEL_BACK_LEFT);
            this.vehicle.setBrake(this.breakingForce, WHEEL_BACK_RIGHT);
        }

        this.applyAerodynamicDrag(speed);
    }

    public update(dt: number): Float32Array<ArrayBufferLike> {
        const speed = this.vehicle.getCurrentSpeedKmHour();
        const rs = Number(Math.abs(speed).toFixed(1));

        // Если скорость равна нулю и мы не нажали газ отправлять только вращение колес
        if (rs === 0 && this.engineForce === 0) {
            const wt1 = this.updateWheelTransform(WHEEL_FRONT_LEFT);
            const wt2 = this.updateWheelTransform(WHEEL_FRONT_RIGHT);
            const wt3 = this.updateWheelTransform(WHEEL_BACK_LEFT);
            const wt4 = this.updateWheelTransform(WHEEL_BACK_RIGHT);

            this.updates[10] = wt1[3];
            this.updates[11] = wt1[4];
            this.updates[12] = wt1[5];
            this.updates[13] = wt1[6];

            this.updates[17] = wt2[3];
            this.updates[18] = wt2[4];
            this.updates[19] = wt2[5];
            this.updates[20] = wt2[6];

            this.updates[24] = wt3[3];
            this.updates[25] = wt3[4];
            this.updates[26] = wt3[5];
            this.updates[27] = wt3[6];

            this.updates[31] = wt4[3];
            this.updates[32] = wt4[4];
            this.updates[33] = wt4[5];
            this.updates[34] = wt4[6];

            this.updates[35] = rs;
            this.updates[36] = this.rpm;
            this.updates[37] = this.currentGear;

            return this.updates;
        }

        const tm = this.vehicle.getChassisWorldTransform();
        const p = tm.getOrigin();
        const q = tm.getRotation();

        this.updates[0] = p.x();
        this.updates[1] = p.y();
        this.updates[2] = p.z();
        this.updates[3] = q.x();
        this.updates[4] = q.y();
        this.updates[5] = q.z();
        this.updates[6] = q.w();

        const wt1 = this.updateWheelTransform(WHEEL_FRONT_LEFT);

        this.updates[7] = wt1[0];
        this.updates[8] = wt1[1];
        this.updates[9] = wt1[2];
        this.updates[10] = wt1[3];
        this.updates[11] = wt1[4];
        this.updates[12] = wt1[5];
        this.updates[13] = wt1[6];

        const wt2 = this.updateWheelTransform(WHEEL_FRONT_RIGHT);

        this.updates[14] = wt2[0];
        this.updates[15] = wt2[1];
        this.updates[16] = wt2[2];
        this.updates[17] = wt2[3];
        this.updates[18] = wt2[4];
        this.updates[19] = wt2[5];
        this.updates[20] = wt2[6];

        const wt3 = this.updateWheelTransform(WHEEL_BACK_LEFT);

        this.updates[21] = wt3[0];
        this.updates[22] = wt3[1];
        this.updates[23] = wt3[2];
        this.updates[24] = wt3[3];
        this.updates[25] = wt3[4];
        this.updates[26] = wt3[5];
        this.updates[27] = wt3[6];

        const wt4 = this.updateWheelTransform(WHEEL_BACK_RIGHT);

        this.updates[28] = wt4[0];
        this.updates[29] = wt4[1];
        this.updates[30] = wt4[2];
        this.updates[31] = wt4[3];
        this.updates[32] = wt4[4];
        this.updates[33] = wt4[5];
        this.updates[34] = wt4[6];

        this.updates[35] = rs;
        this.updates[36] = this.rpm;
        this.updates[37] = this.currentGear;

        return this.updates;
    }

    private updateWheelTransform(i: number): Float32Array<ArrayBufferLike> {
        this.vehicle.updateWheelTransform(i, false);
        const tw = this.vehicle.getWheelTransformWS(i);
        const pw = tw.getOrigin();
        const qw = tw.getRotation();

        return new Float32Array([
            pw.x(), pw.y(), pw.z(),
            qw.x(), qw.y(), qw.z(), qw.w(),
        ]);
    }
}
