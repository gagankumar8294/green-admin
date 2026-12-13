import { NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/mongodb";
import Product from "@/models/Product";

function parseUpdateFields(input) {
  const fields = {};

  if (input.quantity !== undefined) {
    const parsedQty = Number(input.quantity);
    if (!Number.isFinite(parsedQty) || parsedQty < 0) {
      return { error: "Quantity must be a non-negative number" };
    }
    fields.quantity = Math.floor(parsedQty);
  }

  if (typeof input.inStock === "boolean") {
    fields.inStock = input.inStock;
  }

  if (Object.keys(fields).length === 0) {
    return { error: "No valid update fields provided" };
  }

  return { fields };
}

export async function PUT(request) {
  try {
    await connectDB();
    const body = await request.json();

    // Batch per-product updates: { updates: [{ id, quantity?, inStock? }] }
    if (Array.isArray(body.updates)) {
      if (body.updates.length === 0) {
        return NextResponse.json(
          { success: false, message: "No updates provided" },
          { status: 400 }
        );
      }

      const ops = [];
      for (const item of body.updates) {
        if (!item?.id || !mongoose.Types.ObjectId.isValid(item.id)) {
          return NextResponse.json(
            { success: false, message: "Invalid product ID in updates" },
            { status: 400 }
          );
        }

        const { fields, error } = parseUpdateFields(item);
        if (error) {
          return NextResponse.json(
            { success: false, message: error },
            { status: 400 }
          );
        }

        ops.push({
          updateOne: {
            filter: {
              _id: new mongoose.Types.ObjectId(item.id),
              isDeleted: { $ne: true },
            },
            update: { $set: fields },
          },
        });
      }

      const result = await Product.bulkWrite(ops);
      return NextResponse.json({
        success: true,
        modifiedCount: result.modifiedCount,
        matchedCount: result.matchedCount,
      });
    }

    // Uniform bulk update: { ids: [...], quantity?, inStock? }
    const { ids, quantity, inStock } = body;

    if (!Array.isArray(ids) || ids.length === 0) {
      return NextResponse.json(
        { success: false, message: "No product IDs provided" },
        { status: 400 }
      );
    }

    const validIds = ids.filter((id) => mongoose.Types.ObjectId.isValid(id));
    if (validIds.length === 0) {
      return NextResponse.json(
        { success: false, message: "No valid product IDs provided" },
        { status: 400 }
      );
    }

    const { fields: updateFields, error } = parseUpdateFields({
      quantity,
      inStock,
    });
    if (error) {
      return NextResponse.json(
        { success: false, message: error },
        { status: 400 }
      );
    }

    const result = await Product.updateMany(
      { _id: { $in: validIds }, isDeleted: { $ne: true } },
      { $set: updateFields }
    );

    return NextResponse.json({
      success: true,
      modifiedCount: result.modifiedCount,
      matchedCount: result.matchedCount,
    });
  } catch (error) {
    console.error("Bulk stock update error:", error);
    return NextResponse.json(
      { success: false, message: "Failed to bulk update stock" },
      { status: 500 }
    );
  }
}
