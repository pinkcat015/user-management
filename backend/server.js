require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");

const app = express();

app.use(cors());
app.use(express.json());

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("Kết nối MongoDB thành công"))
  .catch((err) => console.error("Lỗi MongoDB:", err));

const UserSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, "Tên không được để trống"],
    minlength: [2, "Tên phải có ít nhất 2 ký tự"],
    trim: true,
  },
  age: {
    type: Number,
    required: [true, "Tuổi không được để trống"],
    min: [0, "Tuổi phải >= 0"],
  },
  email: {
    type: String,
    required: [true, "Email không được để trống"],
    match: [/^\S+@\S+\.\S+$/, "Email không hợp lệ"],
    trim: true,
    unique: true,
  },
  address: {
    type: String,
    trim: true,
  },
});

const User = mongoose.model("User", UserSchema);

function normalizeUserInput(body) {
  const data = {};

  if (body.name !== undefined) {
    data.name = String(body.name).trim();
  }

  if (body.age !== undefined) {
    const ageNumber = Number(body.age);

    if (!Number.isInteger(ageNumber)) {
      return {
        error: "Tuổi phải là số nguyên",
      };
    }

    data.age = ageNumber;
  }

  if (body.email !== undefined) {
    data.email = String(body.email).trim();
  }

  if (body.address !== undefined) {
    data.address = String(body.address).trim();
  }

  return {
    data,
  };
}

function handleMongoError(err, res) {

  if (err.code === 11000 || err.message.includes("E11000") || err.message.includes("duplicate")) {
    return res.status(400).json({
      error: "Email đã tồn tại",
    });
  }

  
  if (err.name === "ValidationError") {
    const firstError = Object.values(err.errors)[0];
    if (firstError?.message) {
      return res.status(400).json({
        error: firstError.message,
      });
    }
  }

  
  return res.status(400).json({
    error: "Yêu cầu không hợp lệ",
  });
}

app.get("/api/users", async (req, res) => {
  try {
    let page = parseInt(req.query.page);
    let limit = parseInt(req.query.limit);
    const search = req.query.search ? String(req.query.search).trim() : "";

    if (!Number.isInteger(page) || page < 1) {
      page = 1;
    }

    if (!Number.isInteger(limit) || ![3, 5, 10].includes(limit)) {
      limit = 5;
    }

    const filter = search
      ? {
          $or: [
            { name: { $regex: search, $options: "i" } },
            { email: { $regex: search, $options: "i" } },
            { address: { $regex: search, $options: "i" } },
          ],
        }
      : {};

    const skip = (page - 1) * limit;

    const [users, total] = await Promise.all([
      User.find(filter).skip(skip).limit(limit),
      User.countDocuments(filter),
    ]);

    const totalPages = Math.ceil(total / limit);

    res.status(200).json({
      page,
      limit,
      total,
      totalPages,
      data: users,
    });
  } catch (err) {
    res.status(500).json({
      error: "Lỗi khi lấy dữ liệu: " + err.message,
    });
  }
});

app.post("/api/users", async (req, res) => {
  try {
    const result = normalizeUserInput(req.body);

    if (result.error) {
      return res.status(400).json({
        error: result.error,
      });
    }

    const newUser = await User.create(result.data);

    res.status(201).json({
      message: "Tạo người dùng thành công",
      data: newUser,
    });
  } catch (err) {
    handleMongoError(err, res);
  }
});

app.put("/api/users/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        error: "ID không hợp lệ",
      });
    }

    const result = normalizeUserInput(req.body);

    if (result.error) {
      return res.status(400).json({
        error: result.error,
      });
    }

    const updatedUser = await User.findByIdAndUpdate(id, result.data, {
      new: true,
      runValidators: true,
    });

    if (!updatedUser) {
      return res.status(404).json({
        error: "Không tìm thấy người dùng",
      });
    }

    res.status(200).json({
      message: "Cập nhật người dùng thành công",
      data: updatedUser,
    });
  } catch (err) {
    handleMongoError(err, res);
  }
});

app.delete("/api/users/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        error: "ID không hợp lệ",
      });
    }

    const deletedUser = await User.findByIdAndDelete(id);

    if (!deletedUser) {
      return res.status(404).json({
        error: "Không tìm thấy người dùng",
      });
    }

    res.status(200).json({
      message: "Xóa người dùng thành công",
    });
  } catch (err) {
    handleMongoError(err, res);
  }
});

const PORT = process.env.PORT || 3001;

app.listen(PORT, () => {
  console.log(`Server đang chạy trên port ${PORT}`);
});