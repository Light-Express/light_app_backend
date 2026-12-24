import {
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
} from 'class-validator';
import {
  ApiField,
  CoordinateField,
  EmailField,
  FullNameField,
  NewPasswordField,
  PhoneField,
  Trim,
} from '../../../common/dto/fields';

// ───────────────────────────── Rider ─────────────────────────────

const RIDER_CHOICES = ['ONLINE', 'OFFLINE'] as const;

export class SetRiderStatusDto {
  @ApiField({ enum: RIDER_CHOICES, example: 'ONLINE' })
  @IsIn(RIDER_CHOICES)
  status: (typeof RIDER_CHOICES)[number];
}

/** Sent every ~5 s while on a job, less often while waiting. */
export class RiderLocationDto {
  @CoordinateField(90, 5.0377)
  lat: number;

  @CoordinateField(180, 7.9128)
  lng: number;

  @ApiField({
    type: Number,
    minimum: 0,
    maximum: 360,
    required: false,
    description: 'Degrees from north',
  })
  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(360)
  heading?: number;

  @ApiField({
    type: String,
    format: 'uuid',
    required: false,
    description: 'The order the rider is on, if any',
  })
  @IsOptional()
  @IsUUID()
  orderId?: string;
}

// ───────────────────────────── Admin ─────────────────────────────

const VehicleText = (example: string, max: number) =>
  ApiField({ type: String, minLength: 2, maxLength: max, example });

export class CreateRiderDto {
  @FullNameField()
  fullName: string;

  @EmailField()
  email: string;

  @PhoneField()
  phone: string;

  @NewPasswordField({ description: 'The rider changes it after signing in' })
  password: string;

  @VehicleText('Honda CG125', 60)
  @Trim()
  @IsString()
  @Length(2, 60)
  vehicle: string;

  @VehicleText('AKS-123-XY', 20)
  @Trim()
  @IsString()
  @Length(2, 20)
  plateNumber: string;
}

export class AssignRiderDto {
  @ApiField({ type: String, format: 'uuid' })
  @IsUUID()
  riderId: string;
}
